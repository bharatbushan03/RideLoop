import { directionDescription, directionLabel } from '@/constants/miet';

describe('organization direction labels', () => {
  it('uses only the first organization name piece in direction copy', () => {
    expect(directionLabel('to_miet', 'MIET College')).toBe('TO MIET');
    expect(directionLabel('from_miet', 'MIET College')).toBe('FROM MIET');
    expect(directionDescription('to_miet', 'MIET College')).toBe('Going TO MIET');
  });
});
