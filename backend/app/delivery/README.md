# Delivery

Pure functions for distance and time. No routes and no database.

| Function | Input | Output |
| --- | --- | --- |
| `distance_km` | two lat/lng points | great-circle distance |
| `eta_minutes` | prep minutes, distance | prep + travel at 20 km/h, rounded up |
| `can_deliver` | distance | whether it is within 20 km |

`CITY_CENTRES` holds the default drop-off point for each city: the mean position of its restaurants.
