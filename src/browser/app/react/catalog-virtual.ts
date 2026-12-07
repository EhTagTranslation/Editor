import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useWindowVirtualizer } from '@tanstack/react-virtual';
import { catalogScrollPosition, rememberCatalogScroll } from '#browser/services/route.service';
import type { RenderedETItem } from '../list/list.component';

export function useCatalogVirtual(
    rows: readonly RenderedETItem[],
    routeKey: string,
    legacyIndex: number,
    loading: boolean,
) {
    const toolbarRef = useRef<HTMLDivElement>(null);
    const bodyRef = useRef<HTMLTableSectionElement>(null);
    const initialized = useRef<string | null>(null);
    const landing = useRef<number | null>(null);
    const [metrics, setMetrics] = useState({ margin: 0, sticky: 0, width: 0 });
    const keyAt = useCallback((index: number) => rows[index].namespace + ':' + rows[index].raw, [rows]);
    const virtualizer = useWindowVirtualizer({
        count: rows.length,
        getItemKey: keyAt,
        estimateSize: () => (metrics.width && metrics.width < 640 ? 112 : 58),
        overscan: 10,
        scrollMargin: metrics.margin,
        scrollPaddingStart: metrics.sticky,
    });
    virtualizer.shouldAdjustScrollPositionOnItemSizeChange = (item, _delta, instance) =>
        landing.current === null && item.end <= (instance.scrollOffset ?? 0) + metrics.sticky;
    const hasRows = rows.length > 0;

    useLayoutEffect(() => {
        const toolbar = toolbarRef.current;
        const body = bodyRef.current;
        const header = body?.previousElementSibling;
        if (!toolbar || !body || !header) return;
        function readLayout() {
            if (!toolbar || !body || !header) return;
            const rect = body.getBoundingClientRect();
            const margin = Math.round(rect.top + window.scrollY);
            const sticky = toolbar.offsetHeight + header.getBoundingClientRect().height;
            const width = Math.round(rect.width);
            setMetrics((last) =>
                last.margin === margin && last.sticky === sticky && last.width === width
                    ? last
                    : { margin, sticky, width },
            );
        }
        readLayout();
        const observer = new ResizeObserver(readLayout);
        observer.observe(toolbar);
        observer.observe(header);
        const filters = toolbar.closest('.catalog')?.querySelector('.filters');
        if (filters) observer.observe(filters);
        window.addEventListener('resize', readLayout);
        return () => {
            observer.disconnect();
            window.removeEventListener('resize', readLayout);
        };
    }, [hasRows]);

    useLayoutEffect(() => {
        if (metrics.width) virtualizer.measure();
    }, [metrics.width, virtualizer]);

    useLayoutEffect(() => {
        if (loading || initialized.current === routeKey || (hasRows && !metrics.width)) return;
        initialized.current = routeKey;
        const previous = catalogScrollPosition();
        const anchor = previous?.row ?? (previous ? undefined : legacyIndex || undefined);
        landing.current = null;
        if (hasRows && anchor !== undefined && Number.isSafeInteger(anchor) && anchor >= 0) {
            const target = Math.min(anchor, rows.length - 1);
            const offset = virtualizer.getOffsetForIndex(target, 'start')?.[0];
            if (offset !== undefined) {
                landing.current = target;
                // One estimated jump, followed by one measured alignment. Never retry after a new scroll.
                virtualizer.scrollToOffset(offset);
            }
        } else if (previous) virtualizer.scrollToOffset(previous.y);
        else if (window.scrollY) window.scrollTo(0, 0);
    }, [hasRows, legacyIndex, loading, metrics.width, routeKey, rows.length, virtualizer]);

    useEffect(() => {
        const href = location.href;
        let timer: number | undefined;
        const save = () => {
            if (location.href === href && initialized.current === routeKey) rememberCatalogScroll();
        };
        const onScroll = () => {
            window.clearTimeout(timer);
            timer = window.setTimeout(save, 120);
        };
        const cancelLanding = () => {
            landing.current = null;
        };
        window.addEventListener('wheel', cancelLanding, { passive: true });
        window.addEventListener('touchstart', cancelLanding, { passive: true });
        window.addEventListener('pointerdown', cancelLanding);
        window.addEventListener('keydown', cancelLanding);
        window.addEventListener('scroll', onScroll, { passive: true });
        window.addEventListener('pagehide', save);
        return () => {
            window.clearTimeout(timer);
            window.removeEventListener('wheel', cancelLanding);
            window.removeEventListener('touchstart', cancelLanding);
            window.removeEventListener('pointerdown', cancelLanding);
            window.removeEventListener('keydown', cancelLanding);
            window.removeEventListener('scroll', onScroll);
            window.removeEventListener('pagehide', save);
        };
    }, [routeKey]);

    const items = virtualizer.getVirtualItems();
    useLayoutEffect(() => {
        const target = landing.current;
        if (target === null || initialized.current !== routeKey) return;
        const row = bodyRef.current?.querySelector('[data-index="' + target + '"]');
        if (!row) return;
        const frame = requestAnimationFrame(() => {
            if (landing.current !== target || !row.isConnected) return;
            landing.current = null;
            const delta = row.getBoundingClientRect().top - metrics.sticky;
            if (Math.abs(delta) > 1) window.scrollBy(0, delta);
        });
        return () => cancelAnimationFrame(frame);
    }, [items, metrics.sticky, routeKey]);
    const total = virtualizer.getTotalSize();
    const topSpacer = items.length ? Math.max(0, items[0].start - metrics.margin) : 0;
    const bottomSpacer = items.length ? Math.max(0, total - (items[items.length - 1].end - metrics.margin)) : total;
    return { bodyRef, toolbarRef, items, topSpacer, bottomSpacer, measureRow: virtualizer.measureElement };
}
