import { parse, render } from '#shared/markdown';

export class MarkdownPipe {
    transform(value: string | null): string {
        value ??= '';
        const ast = parse(value, undefined);
        const html = render(ast, 'html');
        return html;
    }
}
