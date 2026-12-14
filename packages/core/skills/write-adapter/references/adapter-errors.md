# Which error to throw

What `getToken` and `end` throw decides the code the application sees.

| When                                  | Throw                                                                                                       |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| The SDK cannot honor a `forceRefresh` | `AnchorError` with `UNSUPPORTED`                                                                            |
| The provider answers "login required" | `AnchorError` with `INTERACTION_REQUIRED`                                                                   |
| Anything else fails                   | The SDK's error as it threw it; the core wraps it as `TOKEN_FAILED` or `END_FAILED`, with it as the `cause` |

An `AnchorError` keeps its code when it is one of these:

- `SESSION_CHANGED`
- `UNSUPPORTED`
- `INTERACTION_REQUIRED`
- `INVALID_CONFIGURATION`
