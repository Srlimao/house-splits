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
  resolveBillHouseholdId,
  resolveBillCategoryId,
  resolveBillCreatorId,
  insertBillSplitsInDb,
} from '../_billDbHelpers';
import { notifyNewBillServer } from '../_webhooksServer';

export const onRequestGet: PagesFunction<AppEnv> = async (context) => {
  try {
    const auth = await requireAuth(context.request, context.env);
    if ('response' in auth) return auth.response;
    const { ctx } = auth;
    const { request, env } = context;

    const url = new URL(request.url);
    const requestedHouseholdId = url.searchParams.get('household_id');

    let effectiveHouseholdId: string | null = null;
    if (requestedHouseholdId) {
      if (!canAccessHousehold(ctx, requestedHouseholdId)) {
        return jsonResponse({ error: 'Access denied for this household' }, 403);
      }
      effectiveHouseholdId = requestedHouseholdId;
    } else if (!ctx.isSystemManager) {
      if (!ctx.profile?.household_id) {
        return jsonResponse([], 200);
      }
      effectiveHouseholdId = ctx.profile.household_id;
    }

    let billsRes: any[];
    let allSplits: any[];

    if (effectiveHouseholdId) {
      const res = await env.DB.prepare(
        'SELECT * FROM bills WHERE household_id = ? ORDER BY due_date DESC'
      )
        .bind(effectiveHouseholdId)
        .all();
      billsRes = res.results || [];

      const splitRes = await env.DB.prepare(
        'SELECT s.* FROM bill_splits s JOIN bills b ON b.id = s.bill_id WHERE b.household_id = ?'
      )
        .bind(effectiveHouseholdId)
        .all();
      allSplits = splitRes.results || [];
    } else {
      const res = await env.DB.prepare('SELECT * FROM bills ORDER BY due_date DESC').all();
      billsRes = res.results || [];

      const splitRes = await env.DB.prepare('SELECT * FROM bill_splits').all();
      allSplits = splitRes.results || [];
    }

    const splitsByBill: Record<string, any[]> = {};
    allSplits.forEach((s: any) => {
      if (!splitsByBill[s.bill_id]) splitsByBill[s.bill_id] = [];
      const amount = Number(s.amount) || 0;
      const percentage = Number(s.percentage) || 0;
      splitsByBill[s.bill_id].push({
        id: s.id,
        billId: s.bill_id,
        profileId: s.profile_id,
        amount,
        amountDue: amount,
        percentage,
        status: s.status,
        paidAt: s.paid_at,
        markedPaidAt: s.paid_at,
        confirmedAt: s.confirmed_at,
        confirmedPaidAt: s.confirmed_at,
        notes: s.notes,
      });
    });

    const formattedBills = billsRes.map((b: any) => ({
      id: b.id,
      householdId: b.household_id,
      categoryId: b.category_id,
      providerName: b.provider_name,
      invoiceNumber: b.invoice_number,
      paymentEntity: b.payment_entity || undefined,
      paymentReference: b.payment_reference || undefined,
      totalAmount: Number(b.total_amount) || 0,
      currency: b.currency || 'EUR',
      issueDate: b.issue_date,
      dueDate: b.due_date,
      periodStart: b.period_start,
      periodEnd: b.period_end,
      filePath: b.file_path || undefined,
      fileType: b.file_type || undefined,
      fileName:
        b.file_name ||
        (b.file_path && !b.file_path.startsWith('data:')
          ? b.file_path.split('/').pop()?.split('?')[0]
          : undefined),
      fileDataUrl: undefined,
      paidToProvider: Boolean(b.paid_to_provider),
      paidToProviderAt: b.paid_to_provider_at,
      createdBy: b.created_by,
      createdAt: b.created_at,
      splits: splitsByBill[b.id] || [],
    }));

    return jsonResponse(formattedBills, 200);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Error fetching bills';
    return jsonResponse({ error: msg }, 500);
  }
};

export const onRequestPost: PagesFunction<AppEnv> = async (context) => {
  try {
    const auth = await requireAuth(context.request, context.env);
    if ('response' in auth) return auth.response;
    const { ctx } = auth;
    const { request, env } = context;

    const bill = (await request.json().catch(() => ({}))) as any;
    const targetHouseholdId =
      ctx.isSystemManager && bill.householdId ? bill.householdId : ctx.profile?.household_id;

    const householdId = await resolveBillHouseholdId(env.DB, targetHouseholdId);
    if (!householdId) {
      return jsonResponse({ error: 'No valid household found' }, 400);
    }

    if (!canAdminHousehold(ctx, householdId)) {
      return jsonResponse({ error: 'Household admin privileges required to create bills' }, 403);
    }

    const rawPath = bill.filePath || bill.fileDataUrl || null;
    if (!isSafeStoredFilePath(rawPath)) {
      return jsonResponse({ error: 'Unsupported or unsafe file attachment path' }, 400);
    }

    const newId = bill.id || crypto.randomUUID();
    const nowIso = new Date().toISOString();
    const dueDate = bill.dueDate || bill.issueDate || nowIso.split('T')[0];

    const categoryId = await resolveBillCategoryId(env.DB, householdId, bill.categoryId);
    const createdBy = await resolveBillCreatorId(env.DB, householdId, ctx.profile?.id || null);

    const isOversizedDataUrl =
      typeof rawPath === 'string' && rawPath.startsWith('data:') && rawPath.length > MAX_INLINE_DATA_URL_CHARS;
    let safeFilePath: string | null = isOversizedDataUrl ? null : rawPath;
    const fileType = bill.fileType || null;
    const fileName =
      bill.fileName ||
      (typeof safeFilePath === 'string' && !safeFilePath.startsWith('data:')
        ? safeFilePath.split('/').pop()?.split('?')[0]
        : null);

    const insertBillRow = async (pathToPersist: string | null) => {
      await env.DB.prepare(
        `INSERT INTO bills (
          id, household_id, category_id, provider_name, invoice_number, payment_entity, payment_reference,
          total_amount, currency, issue_date, due_date, period_start, period_end, file_path, file_type,
          file_name, paid_to_provider, paid_to_provider_at, created_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(
          newId,
          householdId,
          categoryId,
          bill.providerName || 'Utility Bill',
          bill.invoiceNumber || '',
          typeof bill.paymentEntity === 'string' && bill.paymentEntity.trim()
            ? bill.paymentEntity.trim()
            : null,
          typeof bill.paymentReference === 'string' && bill.paymentReference.trim()
            ? bill.paymentReference.trim()
            : null,
          Number(bill.totalAmount) || 0,
          bill.currency || 'EUR',
          bill.issueDate || null,
          dueDate,
          bill.periodStart || null,
          bill.periodEnd || null,
          pathToPersist,
          fileType,
          fileName,
          bill.paidToProvider ? 1 : 0,
          bill.paidToProviderAt || null,
          createdBy,
          nowIso
        )
        .run();
    };

    try {
      await insertBillRow(safeFilePath);
    } catch (insertErr) {
      if (safeFilePath !== null) {
        safeFilePath = null;
        await insertBillRow(null);
      } else {
        throw insertErr;
      }
    }

    const insertedSplits = await insertBillSplitsInDb(env.DB, newId, householdId, bill.splits || []);

    const catRow = await env.DB.prepare('SELECT name FROM bill_categories WHERE id = ?')
      .bind(categoryId)
      .first<{ name: string }>();

    context.waitUntil(
      notifyNewBillServer(
        env.DB,
        householdId,
        {
          providerName: bill.providerName || 'Utility Bill',
          totalAmount: Number(bill.totalAmount) || 0,
          currency: bill.currency || 'EUR',
          dueDate,
          splits: insertedSplits,
        },
        catRow?.name || 'Utility'
      ).catch(() => {})
    );

    return jsonResponse(
      {
        ...bill,
        id: newId,
        householdId,
        categoryId,
        dueDate,
        filePath: safeFilePath || undefined,
        fileName: fileName || undefined,
        fileType: fileType || undefined,
        fileDataUrl: undefined,
        createdBy,
        splits: insertedSplits,
        createdAt: nowIso,
      },
      201
    );
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Error creating bill';
    return jsonResponse({ error: msg }, 500);
  }
};
