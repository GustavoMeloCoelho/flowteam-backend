import 'dotenv/config';
import { z } from 'zod';
import app from './server/app';

const Env = z.object({
  PORT: z.coerce.number().default(3000)
});

const env = Env.parse(process.env);
app.listen(env.PORT, () => {
  console.log(`[server] Up on http://localhost:${env.PORT}`);
});
