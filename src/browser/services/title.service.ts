export class TitleService {
    constructor() {
        this.title = '';
    }
    private _title: string | undefined;
    get title(): string | undefined {
        return this._title;
    }
    set title(value: string | undefined) {
        value = (value ?? '').trim();
        if (value) {
            document.title = value + ' - EhTag Editor';
        } else {
            document.title = 'EhTag Editor';
        }
        this._title = value;
    }
}
