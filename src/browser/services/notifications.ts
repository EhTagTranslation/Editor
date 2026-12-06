import { BehaviorSubject } from 'rxjs';
import { environment } from '../environments/environment';
interface Notice {
    message: string;
    retry?: () => void;
}
const current = new BehaviorSubject<Notice | null>(null);
let timer: number | undefined;
export const notifications = {
    current,
    show(message: string, retry?: () => void) {
        window.clearTimeout(timer);
        current.next({ message, retry });
        if (environment.production) timer = window.setTimeout(() => current.next(null), 10000);
    },
};
