# weather

Current conditions and a short daily forecast for one point on Earth, from Open-Meteo.

## Inputs

| name | type | required | meaning |
|---|---|---|---|
| `latitude` | number | yes | Decimal degrees, -90 to 90 |
| `longitude` | number | yes | Decimal degrees, -180 to 180 |
| `days` | integer | no | Forecast days, 1 to 7 (default 3) |

There is no place-name input. Geocoding is a second host, and a tool reaches exactly one; the model supplies the coordinates.

## Output

```json
{
  "latitude": 52.52, "longitude": 13.41, "timezone": "Europe/Berlin",
  "current": { "time": "...", "temperature_c": 11.3, "weather_code": 3, "wind_speed_kmh": 9.4 },
  "daily": [ { "date": "2026-10-21", "temperature_max_c": 13.1, "temperature_min_c": 7.2, "precipitation_mm": 0.0, "weather_code": 3 } ]
}
```

`weather_code` is the WMO interpretation code Open-Meteo uses (0 clear, 1 to 3 cloud cover, 45 and 48 fog, 51 to 67 drizzle and rain, 71 to 77 snow, 80 to 82 showers, 95 to 99 thunderstorm).

## Exposure

`neutral`. The output is machine data, not text authored by a person, so it confers no label on the session. A prompt such as "what is the weather at 52.52, 13.41, then save it to notes.txt" runs end to end. This is the one tool in the first batch that a sink can follow.

## Example prompt

"What is the weather at 40.71, -74.01 for the next five days?"

## Upstream

`api.open-meteo.com`, free for non-commercial use without a key, fair-use rate limits. The tool sends a `User-Agent` naming this repo.

## Credentials

None.
