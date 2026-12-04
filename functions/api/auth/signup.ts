import { jsonResponse } from '../_auth';

export const onRequestPost: PagesFunction = async () => {
  return jsonResponse(
    {
      error:
        'Password authentication has been replaced by Dunhas Google Sign-In (https://auth.dunhas.com).',
    },
    410
  );
};
