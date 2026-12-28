import { describe, expect, it } from 'vitest';
import { qrTargetFor, rankAddresses } from '../src/addresses.js';

describe('the addresses shown and put in the QR code', () => {
  it('ranks home networks first and leaves out link-local (169.254) addresses', () => {
    expect(rankAddresses(['172.20.0.5', '169.254.10.1', '10.0.0.7', '192.168.1.20'])).toEqual(['192.168.1.20', '10.0.0.7', '172.20.0.5']);
  });
  it('never puts localhost in the QR code', () => {
    expect(qrTargetFor(['http://192.168.1.20:3000'])).toBe('http://192.168.1.20:3000');
    expect(qrTargetFor([])).toBeNull();
  });
});
