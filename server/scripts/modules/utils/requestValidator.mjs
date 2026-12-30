export default class RequestValidator {
	static validWeatherBodyKeys = [
		'stationName', 'locationCity', 'locationState',
		'temperature', 'conditionText', 'weatherConditionCode',
		'humidity', 'dewPoint', 'ceiling',
		'visibility', 'pressure', 'cloudCover',
		'uvIndex', 'windSpeed', 'windDirection',
		'windGust', 'lastUpdated',
	];

	static validPwsRequestKeys = [
		'ID', 'PASSWORD', 'dateutc',
		'winddir', 'windspeedmph', 'windgustmph', 'windgustdir',
		'humidity', 'dewptf', 'tempf', 'weather',
		'UV', 'visibility', 'baromin',
	];

	static isValidEcowittStyleBody(body) {
		if (typeof body !== 'object' || body === null) {
			return false;
		}

		return this.validWeatherBodyKeys.every((key) => Object.prototype.hasOwnProperty.call(body, key));
	}

	static isValidWuPwsRequest(url) {
		if (typeof url !== 'object' || url === null) {
			console.error('Received invalid PWS request object');
			return false;
		}

		const requiredAuthKeys = ['ID', 'PASSWORD', 'dateutc'];
		if (!requiredAuthKeys.every((key) => Object.prototype.hasOwnProperty.call(url, key)
			&& typeof url[key] === 'string' && url[key].trim().length > 0)) {
			console.error('Received request with missing or empty required ID, PASSWORD, or dateutc keys');
			return false;
		}

		const requiredKeys = this.validPwsRequestKeys;

		if (!requiredKeys.every((key) => Object.prototype.hasOwnProperty.call(url, key))) {
			console.error(`Received request with missing weather data keys. Required keys are: ${requiredKeys.join(', ')}`);
			return false;
		}

		return true;
	}
}
