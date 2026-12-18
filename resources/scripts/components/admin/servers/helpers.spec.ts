import { describe, expect, it } from 'vitest';
import type { AdminAllocation } from '@/api/admin/nodes/queries';
import { allocationLabel, serverDetailsBodyFromFormValues } from './helpers';

const allocation = (alias: string | null): AdminAllocation => ({
    object: 'allocation',
    attributes: {
        id: 1,
        ip: '10.0.0.1',
        alias,
        port: 25565,
        notes: null,
        server_id: null,
        server_name: null,
        assigned: false,
    },
});

describe('allocationLabel', () => {
    it('prefers an alias that differs from the IP', () => {
        expect(allocationLabel(allocation('play.example.com'))).toBe('play.example.com:25565');
    });

    it('falls back to the IP for a missing, empty, or redundant alias', () => {
        expect(allocationLabel(allocation(null))).toBe('10.0.0.1:25565');
        expect(allocationLabel(allocation(''))).toBe('10.0.0.1:25565');
        expect(allocationLabel(allocation('10.0.0.1'))).toBe('10.0.0.1:25565');
    });
});

describe('server details banner', () => {
    const details = {
        name: 'Survival',
        user: 1,
        externalId: '',
        description: '',
        bannerUrl: '',
    };

    it('sends a trimmed server banner URL or null to inherit the egg banner', () => {
        expect(
            serverDetailsBodyFromFormValues({
                ...details,
                bannerUrl: ' https://cdn.example.test/banners/survival.jpg ',
            }).banner_url
        ).toBe('https://cdn.example.test/banners/survival.jpg');
        expect(serverDetailsBodyFromFormValues(details).banner_url).toBeNull();
    });
});
