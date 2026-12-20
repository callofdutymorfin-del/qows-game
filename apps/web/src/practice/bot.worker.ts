import { planTurn, type Request } from './bot.js';
self.onmessage = (event: MessageEvent<Request>) => self.postMessage(planTurn(event.data));
