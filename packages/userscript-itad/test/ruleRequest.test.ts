import { describe, expect, it } from 'vitest';

import { formatLimits, parseRuleRequest, RuleRequestError, sameLimits } from '../src/ruleRequest';

describe('parseRuleRequest', () => {
    it('reads the price and the cut', () => {
        expect(parseRuleRequest('#ekko-rule=161,35')).toEqual({ price: 161, cut: 35 });
    });

    it('takes a price with decimals', () => {
        expect(parseRuleRequest('#ekko-rule=161.35,35')).toEqual({ price: 161.35, cut: 35 });
    });

    it('ignores other hashes', () => {
        expect(parseRuleRequest('')).toBeNull();
        expect(parseRuleRequest('#reviews')).toBeNull();
    });

    it.each(['#ekko-rule=', '#ekko-rule=161', '#ekko-rule=161,-5', '#ekko-rule=161,101', '#ekko-rule=0,35', '#ekko-rule=161,35.5', '#ekko-rule=abc,35'])(
        'refuses %s',
        hash => {
            expect(() => parseRuleRequest(hash)).toThrow(RuleRequestError);
        },
    );
});

describe('sameLimits', () => {
    it('takes prices within half a cent as the same', () => {
        expect(sameLimits({ price: 161, cut: 35 }, { price: 161.001, cut: 35 })).toBe(true);
        expect(sameLimits({ price: 161, cut: 35 }, { price: 161.01, cut: 35 })).toBe(false);
        expect(sameLimits({ price: 161, cut: 35 }, { price: 161, cut: 30 })).toBe(false);
    });
});

describe('formatLimits', () => {
    it('shows whole prices without decimals', () => {
        expect(formatLimits({ price: 161, cut: 35 })).toBe('≤161、35%');
        expect(formatLimits({ price: 161.5, cut: 35 })).toBe('≤161.50、35%');
    });

    it('names a currency other than TWD', () => {
        expect(formatLimits({ price: 2, cut: 90 }, 'USD')).toBe('≤2 USD、90%');
        expect(formatLimits({ price: 161, cut: 35 }, 'TWD')).toBe('≤161、35%');
    });
});
