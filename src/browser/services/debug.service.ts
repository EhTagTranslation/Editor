import { environment } from '../environments/environment';

export class DebugService {
    log(...args: unknown[]): void {
        if (!environment.production) {
            console.log(...args);
        }
    }
    error(...args: unknown[]): void {
        if (!environment.production) {
            console.error(...args);
        }
    }
}
