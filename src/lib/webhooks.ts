import { apiClient } from './apiClient';

export async function testDiscordWebhook(householdId: string, discordUrl: string): Promise<boolean> {
  try {
    await apiClient.webhooks.test(householdId, discordUrl);
    return true;
  } catch (err) {
    console.warn('Discord webhook test failed', err);
    return false;
  }
}
