import {
  AppEnv,
  canAccessHousehold,
  canAdminHousehold,
  isSafeStoredFilePath,
  jsonResponse,
  requireAuth,
} from '../_auth';
import {
  MAX_INLINE_DATA_URL_CHARS,
  insertBillSplitsInDb,
  updateSingleSplitInDb,
} from '../_billDbHelpers';
import { notifyPaymentMadeServer } from '../_webhooksServer';

const ADMIN_BILL_FIELDS = [
  'paidToProvider',
  'paidToProviderAt',
  'totalAmount',
  'providerName',
  'dueDate',
  'invoiceNumber',
  'paymentEntity',
  'paymentReference',
  'filePath',
  'fileName',
  'fileType',
  'fileDataUrl',
  'splits',
];

export const onRequestPut: PagesFunction<AppEnv> = async (context) => {
  try {
    const auth = await requireAuth(context.request, context.env);
    if ('response' in auth) return auth.response;
    const { ctx } = auth;
    const { params, request, env } = context;
    const billId = params.id as string;

    const existingBill = await env.DB.prepare(
      'SELECT id, household_id, provider_name, currency FROM bills WHERE id = ?'
    )
      .bind(billId)
      .first<{ id: string; household_id: string; provider_name: string; currency: string }>();

    if (!existingBill) {
      return jsonResponse({ error: 'Bill not found' }, 404);
    }

    if (!canAccessHousehold(ctx, existingBill.household_id)) {
      return jsonResponse({ error: 'Access denied for this bill' }, 403);
    }

    const body = (await request.json().catch(() => ({}))) as Record<string, any>;
    const isAdmin = canAdminHousehold(ctx, existingBill.household_id);

    if (!isAdmin) {
      const hasAdminFields = ADMIN_BILL_FIELDS.some((key) => body[key] !== undefined);
      if (hasAdminFields || !body.splitUpdate) {
        return jsonResponse({ error: 'Household admin privileges required' }, 403);
      }
      const { profileId, status } = body.splitUpdate;
      if (!ctx.profile || profileId !== ctx.profile.id || status !== 'paid_to_admin') {
        return jsonResponse(
          { error: 'Members can only mark their own split share as paid to admin' },
          403
        );
      }
    }

    if (body.paidToProvider !== undefined) {
      await env.DB.prepare(
        'UPDATE bills SET paid_to_provider = ?, paid_to_provider_at = ?, updated_at = datetime("now") WHERE id = ?'
      )
        .bind(body.paidToProvider ? 1 : 0, body.paidToProviderAt || null, billId)
        .run();
    }

    if (body.totalAmount !== undefined) {
      await env.DB.prepare(
        'UPDATE bills SET total_amount = ?, updated_at = datetime("now") WHERE id = ?'
      )
        .bind(Number(body.totalAmount) || 0, billId)
        .run();
    }

    if (body.providerName !== undefined) {
      await env.DB.prepare(
        'UPDATE bills SET provider_name = ?, updated_at = datetime("now") WHERE id = ?'
      )
        .bind(String(body.providerName), billId)
        .run();
    }

    if (body.dueDate !== undefined) {
      await env.DB.prepare(
        'UPDATE bills SET due_date = ?, updated_at = datetime("now") WHERE id = ?'
      )
        .bind(String(body.dueDate), billId)
        .run();
    }

    if (body.invoiceNumber !== undefined) {
      await env.DB.prepare(
        'UPDATE bills SET invoice_number = ?, updated_at = datetime("now") WHERE id = ?'
      )
        .bind(body.invoiceNumber || null, billId)
        .run();
    }

    if (body.paymentEntity !== undefined) {
      const entityVal =
        typeof body.paymentEntity === 'string' && body.paymentEntity.trim()
          ? body.paymentEntity.trim()
          : null;
      await env.DB.prepare(
        'UPDATE bills SET payment_entity = ?, updated_at = datetime("now") WHERE id = ?'
      )
        .bind(entityVal, billId)
        .run();
    }

    if (body.paymentReference !== undefined) {
      const refVal =
        typeof body.paymentReference === 'string' && body.paymentReference.trim()
          ? body.paymentReference.trim()
          : null;
      await env.DB.prepare(
        'UPDATE bills SET payment_reference = ?, updated_at = datetime("now") WHERE id = ?'
      )
        .bind(refVal, billId)
        .run();
    }

    if (
      body.filePath !== undefined ||
      body.fileName !== undefined ||
      body.fileType !== undefined ||
      body.fileDataUrl !== undefined
    ) {
      const rawPath = body.filePath || body.fileDataUrl || null;
      if (!isSafeStoredFilePath(rawPath)) {
        return jsonResponse({ error: 'Unsupported or unsafe file attachment path' }, 400);
      }

      const isOversizedDataUrl =
        typeof rawPath === 'string' &&
        rawPath.startsWith('data:') &&
        rawPath.length > MAX_INLINE_DATA_URL_CHARS;
      const safeFilePath = isOversizedDataUrl ? null : rawPath || null;
      const fileType = body.fileType || null;
      const fileName =
        body.fileName ||
        (typeof safeFilePath === 'string' && !safeFilePath.startsWith('data:')
          ? safeFilePath.split('/').pop()?.split('?')[0]
          : null);

      try {
        await env.DB.prepare(
          'UPDATE bills SET file_path = ?, file_type = ?, file_name = ?, updated_at = datetime("now") WHERE id = ?'
        )
          .bind(safeFilePath, fileType, fileName, billId)
          .run();
      } catch (fileErr) {
        if (safeFilePath !== null) {
          await env.DB.prepare(
            'UPDATE bills SET file_path = NULL, file_type = ?, file_name = ?, updated_at = datetime("now") WHERE id = ?'
          )
            .bind(fileType, fileName, billId)
            .run();
        } else {
          throw fileErr;
        }
      }
    }

    if (body.splits && Array.isArray(body.splits)) {
      await env.DB.prepare('DELETE FROM bill_splits WHERE bill_id = ?').bind(billId).run();
      await insertBillSplitsInDb(env.DB, billId, existingBill.household_id, body.splits);
    }

    if (body.splitUpdate) {
      await updateSingleSplitInDb(env.DB, billId, body.splitUpdate);

      if (body.splitUpdate.status === 'paid_to_admin') {
        const [payerRow, splitRow] = await Promise.all([
          env.DB.prepare('SELECT full_name, email FROM profiles WHERE id = ?')
            .bind(body.splitUpdate.profileId)
            .first<{ full_name: string; email: string }>(),
          env.DB.prepare('SELECT amount FROM bill_splits WHERE bill_id = ? AND profile_id = ?')
            .bind(billId, body.splitUpdate.profileId)
            .first<{ amount: number }>(),
        ]);

        if (payerRow) {
          context.waitUntil(
            notifyPaymentMadeServer(
              env.DB,
              existingBill.household_id,
              payerRow.full_name || payerRow.email,
              Number(splitRow?.amount) || 0,
              existingBill.currency
            ).catch(() => {})
          );
        }
      }
    }

    return jsonResponse({ success: true }, 200);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Error updating bill';
    return jsonResponse({ error: msg }, 500);
  }
};

export const onRequestDelete: PagesFunction<AppEnv> = async (context) => {
  try {
    const auth = await requireAuth(context.request, context.env);
    if ('response' in auth) return auth.response;
    const { ctx } = auth;
    const { params, env } = context;
    const billId = params.id as string;

    const existingBill = await env.DB.prepare('SELECT id, household_id FROM bills WHERE id = ?')
      .bind(billId)
      .first<{ id: string; household_id: string }>();

    if (!existingBill) {
      return jsonResponse({ error: 'Bill not found' }, 404);
    }

    if (!canAdminHousehold(ctx, existingBill.household_id)) {
      return jsonResponse({ error: 'Household admin privileges required to delete bills' }, 403);
    }

    await env.DB.prepare('DELETE FROM bill_splits WHERE bill_id = ?').bind(billId).run();
    await env.DB.prepare('DELETE FROM bills WHERE id = ?').bind(billId).run();

    return jsonResponse({ success: true }, 200);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Error deleting bill';
    return jsonResponse({ error: msg }, 500);
  }
};
