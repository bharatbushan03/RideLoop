import { awsRouteSummaryToEstimate } from '@/services/maps/aws-provider';

describe('AWS route distance conversion', () => {
  it('keeps AWS Routes V2 distance in meters instead of multiplying it by 1000', () => {
    const estimate = awsRouteSummaryToEstimate({ Distance: 244237, Duration: 14875 });

    expect(estimate).toEqual({
      distanceMeters: 244237,
      distanceLabel: '244 km',
      durationSeconds: 14875,
      durationLabel: '4 h 8 min',
      method: 'directions',
    });
  });

  it('returns no directions estimate when AWS does not provide a positive distance', () => {
    expect(awsRouteSummaryToEstimate({ Distance: 0, Duration: 10 })).toBeNull();
    expect(awsRouteSummaryToEstimate()).toBeNull();
  });
});
