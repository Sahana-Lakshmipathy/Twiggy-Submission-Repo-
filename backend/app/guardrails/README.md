# Guardrails

Safety rules in code. A prompt, a model or a restaurant description cannot switch them off.

| Function | Input | Output |
| --- | --- | --- |
| `violations` | dish, profile | reasons the user must not get the dish |
| `ensure_safe` | dish, profile | nothing, or `422 dish_blocked` |
| `safe_dish_clauses` | profile | the same rules as SQL filters |
| `second_yes_reasons` | total, budget | reasons the user must confirm twice |

## Business logic

| Diet | Allowed dishes |
| --- | --- |
| `veg` | veg |
| `jain` | veg and marked Jain friendly |
| `eggetarian` | veg and egg |
| `nonveg` | everything |

- A dish with any of the user's allergens is refused, whatever the diet.
- Dishes are checked when added to the cart, at preview and again when the order is placed.
- A total above ₹2,000 or above the user's budget needs a second yes. It is not refused, because people do order for
  an office.
- A test compares the SQL and Python versions on all 3,000 dishes.
