import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  cartoTileUrl,
  mapsProvider,
  osrmToAzure,
  osrmUrl,
  parseRoutePoints,
  photonFeaturesToAzure,
  photonReverseToAzure,
  photonSearchUrl,
} from './osm-maps.js';

describe('openstreetmap fallback', () => {
  it('uses the free provider unless Azure is requested', () => {
    assert.equal(mapsProvider({}), 'osm');
    assert.equal(mapsProvider({ MAPS_PROVIDER: 'azure' }), 'azure');
    assert.equal(mapsProvider({ MAPS_PROVIDER: 'OSM' }), 'osm');
  });

  it('builds a CARTO road tile and biases Photon search to India', () => {
    assert.equal(
      cartoTileUrl('dark', 12, 2899, 1653),
      'https://basemaps.cartocdn.com/rastertiles/dark_all/12/2899/1653.png',
    );
    const search = photonSearchUrl({ query: 'Jammu', limit: '5', lat: '32.7', lon: '74.8' });
    assert.equal(search.searchParams.get('q'), 'Jammu');
    assert.equal(search.searchParams.get('bbox'), '68.1,6.5,97.4,37.2');
    assert.equal(search.searchParams.get('lat'), '32.7');
  });

  it('turns a Photon place into the search shape the apps already read', () => {
    const azure = photonFeaturesToAzure({
      features: [
        {
          geometry: { coordinates: [74.857, 32.7266] },
          properties: { osm_id: 42, name: 'University of Jammu', city: 'Jammu', state: 'Jammu and Kashmir', country: 'India' },
        },
      ],
    });
    assert.equal(azure.results[0].position.lat, 32.7266);
    assert.equal(azure.results[0].position.lon, 74.857);
    assert.equal(azure.results[0].poi.name, 'University of Jammu');
    assert.match(azure.results[0].address.freeformAddress, /Jammu/);
  });

  it('keeps a tapped point when reverse search has no address', () => {
    const azure = photonReverseToAzure({ features: [] }, 32.73, 74.86);
    assert.equal(azure.addresses[0].address.freeformAddress, 'Selected location');
    assert.equal(azure.addresses[0].position.lat, 32.73);
    assert.equal(azure.addresses[0].position.lon, 74.86);
  });

  it('turns an OSRM route into distance, a line, and a right turn', () => {
    const points = parseRoutePoints('32.70,74.80:32.71,74.81');
    assert.equal(osrmUrl(points).pathname.endsWith('/74.8,32.7;74.81,32.71'), true);

    const azure = osrmToAzure({
      code: 'Ok',
      routes: [
        {
          distance: 1500.4,
          duration: 180.2,
          geometry: {
            coordinates: [
              [74.8, 32.7],
              [74.805, 32.705],
              [74.81, 32.71],
            ],
          },
          legs: [
            {
              steps: [
                { maneuver: { type: 'depart', location: [74.8, 32.7] }, name: 'Canal Road', distance: 0 },
                { maneuver: { type: 'turn', modifier: 'right', location: [74.805, 32.705] }, name: 'Canal Road', distance: 800 },
              ],
            },
          ],
        },
      ],
    });

    assert.equal(azure.routes[0].summary.lengthInMeters, 1500);
    assert.equal(azure.routes[0].summary.travelTimeInSeconds, 180);
    assert.equal(azure.routes[0].legs[0].points.length, 3);
    assert.equal(azure.routes[0].legs[0].points[0].latitude, 32.7);
    const turn = azure.routes[0].guidance.instructions[1];
    assert.equal(turn.instruction.maneuver, 'TURN_RIGHT');
    assert.equal(turn.instruction.message, 'Turn right onto Canal Road');
    assert.equal(turn.pointIndex, 1);
  });

  it('rejects a route that is not two coordinates', () => {
    assert.equal(parseRoutePoints('32.7,74.8'), null);
    assert.equal(parseRoutePoints('nope:32.7,74.8'), null);
    assert.equal(osrmToAzure({ code: 'NoRoute', routes: [] }), null);
  });
});
