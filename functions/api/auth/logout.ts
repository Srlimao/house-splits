import { clearLegacySessionCookieHeader, jsonResponse } from '../_auth';

export const onRequestPost: PagesFunction = async () => {
  return jsonResponse({ success: true }, 200, {
    'Set-Cookie': clearLegacySessionCookieHeader(),
  });
};
