import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import RequestValidator from '../server/scripts/modules/utils/requestValidator.mjs';
import WeatherUndergroundPwsMapper from '../server/scripts/modules/utils/weatherUndergroundPwsMapper.mjs';
import { getConditionText } from '../server/scripts/modules/utils/weather.mjs';

const validPwsPayload = {
	ID: 'STATION1',
	PASSWORD: 'secret',
	dateutc: '2026-12-30T00:00:00Z',
	winddir: '180',
	windspeedmph: '10',
	windgustmph: '15',
	windgustdir: '190',
	humidity: '55',
	dewptf: '50',
	tempf: '68',
	weather: 'CLR',
	UV: '3',
	visibility: '10',
	baromin: '29.92',
};

describe('RequestValidator', () => {
	it('accepts a valid WU PWS payload including baromin', () => {
		assert.equal(RequestValidator.isValidWuPwsRequest(validPwsPayload), true);
	});

	it('rejects null or non-object PWS payloads', () => {
		assert.equal(RequestValidator.isValidWuPwsRequest(null), false);
		assert.equal(RequestValidator.isValidWuPwsRequest('invalid'), false);
	});

	it('rejects PWS payloads missing baromin', () => {
		const { baromin, ...withoutBaromin } = validPwsPayload;
		assert.equal(RequestValidator.isValidWuPwsRequest(withoutBaromin), false);
	});

	it('rejects PWS payloads with empty PASSWORD or ID', () => {
		assert.equal(RequestValidator.isValidWuPwsRequest({ ...validPwsPayload, PASSWORD: '   ' }), false);
		assert.equal(RequestValidator.isValidWuPwsRequest({ ...validPwsPayload, ID: '' }), false);
	});

	it('rejects inherited prototype keys in isValidEcowittStyleBody', () => {
		assert.equal(RequestValidator.isValidEcowittStyleBody(Object.create(null)), false);
		const validBody = Object.fromEntries(RequestValidator.validWeatherBodyKeys.map((k) => [k, '1']));
		assert.equal(RequestValidator.isValidEcowittStyleBody(validBody), true);
		const inherited = Object.create(validBody);
		assert.equal(RequestValidator.isValidEcowittStyleBody(inherited), false);
	});
});

describe('WeatherUndergroundPwsMapper', () => {
	it('maps valid PWS request including baromin pressure and ISO date', () => {
		const mapped = WeatherUndergroundPwsMapper.mapsPWSRequestToWeatherBody(validPwsPayload);
		assert.equal(mapped.locationCity, 'STATION1');
		assert.equal(mapped.lastUpdated, '2026-12-30T00:00:00.000Z');
		assert.equal(mapped.humidity, '55');
		assert.ok(typeof mapped.pressure === 'number' || typeof mapped.pressure === 'string');
	});

	it('falls back to a valid ISO timestamp when dateutc is invalid', () => {
		const mapped = WeatherUndergroundPwsMapper.mapsPWSRequestToWeatherBody({
			...validPwsPayload,
			dateutc: 'not-a-date',
		});
		assert.equal(Number.isNaN(new Date(mapped.lastUpdated).getTime()), false);
	});
});

describe('weather.mjs getConditionText', () => {
	it('returns known condition text for valid WMO codes', () => {
		assert.equal(getConditionText(0), 'Clear sky');
		assert.equal(getConditionText(95), 'Thunderstorm');
	});

	it('handles unknown WMO codes without throwing', () => {
		assert.equal(getConditionText(999), 'unknown weather condition with code: 999');
	});
});
