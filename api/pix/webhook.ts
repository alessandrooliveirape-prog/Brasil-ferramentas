import { handlePixWebhook } from '../_pixEngine';
export default async function handler(req: any, res: any) {
  return handlePixWebhook(req, res);
}
