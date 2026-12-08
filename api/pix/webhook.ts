import { handlePixWebhook } from '../_pixEngine.js';
export default async function handler(req: any, res: any) {
  return handlePixWebhook(req, res);
}
