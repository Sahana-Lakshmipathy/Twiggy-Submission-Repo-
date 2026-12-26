# Profile

Who the user is as an eater: diet, allergens, delivery address and default budget.

| Route | Input | Output |
| --- | --- | --- |
| `GET /api/profile` | | the profile, with the username |
| `PUT /api/profile` | the full profile | the saved profile; the first call creates it |

| Field | Rule |
| --- | --- |
| `diet` | `veg`, `jain`, `eggetarian` or `nonveg` |
| `allergens` | `dairy`, `egg`, `gluten`, `peanut`, `shellfish`, `soy`, `tree_nut` |
| `city` | Bengaluru, Chennai, Delhi, Hyderabad, Mumbai or Pune |
| `address`, `lat`, `lng` | optional; default to the city centre. With coordinates only, the address is "Pinned spot in" the city |
| `budget` | optional, rupees per order |

## Business logic

- Common allergen names are mapped to dataset names: `peanuts` to `peanut`, `milk` to `dairy`, `nuts` to both nut types.
- An allergen the dataset does not label, such as sesame, is refused with 422. Accepting it would promise a check we
  cannot make.
- `lat` and `lng` come together or not at all.
- A new account has no profile, and `GET` answers `409 profile_needed` until it is saved once.
- `PUT` replaces everything, so the whole profile is validated each time.
- The username belongs to the account. `PUT` ignores one that is sent.
