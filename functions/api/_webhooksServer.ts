import { isValidDiscordWebhookUrl } from './_auth';

interface HouseholdWebhookRow {
  name: string;
  currency: string;
  webhook_settings: string | null;
}

interface ParsedWebhookConfig {
  discordUrl: string;
  notifyOnNewBill: boolean;
  notifyOnPayment: boolean;
}

function parseWebhookConfig(raw: string | null): ParsedWebhookConfig {
  if (!raw) {
    return { discordUrl: '', notifyOnNewBill: true, notifyOnPayment: true };
  }
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const discordUrl =
      typeof parsed.discordUrl === 'string'
        ? parsed.discordUrl
        : typeof parsed.discord_url === 'string'
        ? parsed.discord_url
        : '';
    return {
      discordUrl: discordUrl.trim(),
      notifyOnNewBill: Boolean(parsed.notifyOnNewBill ?? parsed.notify_on_new_bill ?? true),
      notifyOnPayment: Boolean(parsed.notifyOnPayment ?? parsed.notify_on_payment ?? true),
    };
  } catch {
    return { discordUrl: '', notifyOnNewBill: true, notifyOnPayment: true };
  }
}

function formatAmount(amount: number, currency: string): string {
  const symbols: Record<string, string> = { EUR: '€', USD: '$', GBP: '£', BRL: 'R$' };
  const sym = symbols[currency] || currency || '€';
  return `${sym}${(Number(amount) || 0).toFixed(2)}`;
}

export async function sendDiscordWebhookServer(url: string, payload: unknown): Promise<boolean> {
  if (!isValidDiscordWebhookUrl(url)) return false;
  try {
    const res = await fetch(url.trim(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function notifyNewBillServer(
  db: D1Database,
  householdId: string,
  bill: {
    providerName: string;
    totalAmount: number;
    currency: string;
    dueDate: string;
    splits: { profileId: string; percentage: number; amountDue: number }[];
  },
  categoryName: string
): Promise<boolean> {
  const house = await db
    .prepare('SELECT name, currency, webhook_settings FROM households WHERE id = ?')
    .bind(householdId)
    .first<HouseholdWebhookRow>();
  if (!house) return false;

  const cfg = parseWebhookConfig(house.webhook_settings);
  if (!cfg.notifyOnNewBill || !isValidDiscordWebhookUrl(cfg.discordUrl)) return false;

  const { results: profiles } = await db
    .prepare('SELECT id, full_name, email FROM profiles WHERE household_id = ?')
    .bind(householdId)
    .all<{ id: string; full_name: string; email: string }>();

  const nameMap = new Map((profiles || []).map((p) => [p.id, p.full_name || p.email]));
  const currency = bill.currency || house.currency || 'EUR';

  const fields = (bill.splits || []).map((s) => ({
    name: `${nameMap.get(s.profileId) || 'Roommate'} (${s.percentage}%)`,
    value: formatAmount(s.amountDue, currency),
    inline: true,
  }));

  return sendDiscordWebhookServer(cfg.discordUrl, {
    username: 'HouseSplits Bot',
    embeds: [
      {
        title: `New ${categoryName} Bill Uploaded`,
        description: `**Provider:** ${bill.providerName}\n**Total Amount:** ${formatAmount(
          bill.totalAmount,
          currency
        )}\n**Due Date:** ${bill.dueDate}`,
        color: 1095905,
        fields,
        footer: { text: `${house.name} • HouseSplits` },
        timestamp: new Date().toISOString(),
      },
    ],
  });
}

export async function notifyPaymentMadeServer(
  db: D1Database,
  householdId: string,
  payerName: string,
  amount: number,
  currency: string
): Promise<boolean> {
  const house = await db
    .prepare('SELECT name, currency, webhook_settings FROM households WHERE id = ?')
    .bind(householdId)
    .first<HouseholdWebhookRow>();
  if (!house) return false;

  const cfg = parseWebhookConfig(house.webhook_settings);
  if (!cfg.notifyOnPayment || !isValidDiscordWebhookUrl(cfg.discordUrl)) return false;

  return sendDiscordWebhookServer(cfg.discordUrl, {
    username: 'HouseSplits Bot',
    embeds: [
      {
        title: 'Payment Sent to Admin',
        description: `**${payerName}** marked **${formatAmount(
          amount,
          currency || house.currency || 'EUR'
        )}** as paid to the House Admin.`,
        color: 16750848,
        footer: { text: `${house.name} • Awaiting Admin confirmation` },
        timestamp: new Date().toISOString(),
      },
    ],
  });
}
