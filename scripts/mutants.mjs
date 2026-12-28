// Each one is a mistake that a test has to notice. `find` has to fit exactly one place in its file.
export const mutants = [
  {
    file: "packages/core/src/utils/internal/runtime/SessionRuntime.ts",
    find: "const current = read.revision > this.#committed;",
    replace: "const current = true;",
    describes: "a read overwriting a newer observation (the commit rule)",
  },
  {
    file: "packages/core/src/utils/internal/runtime/SessionRuntime.ts",
    find: 'if (result !== null && result.local === "completed") {',
    replace: 'if (result !== null && result.local !== "not-applicable") {',
    describes: "an ending that proved nothing locally taken for a sign-out",
  },
  {
    file: "packages/core/src/utils/internal/runtime/SessionRuntime.ts",
    find: 'if (phase.phase !== "OPEN" || revision < this.#committed) {',
    replace: 'if (phase.phase !== "OPEN") {',
    describes:
      "a newer push a listener made overwritten by the older answer it interrupted",
  },
  {
    file: "packages/core/src/utils/internal/runtime/SessionRuntime.ts",
    find: 'if (this.#phase.phase === "OPENING" || this.#activeRead !== null) {',
    replace: 'if (this.#phase.phase === "OPENING") {',
    describes:
      "a second read beside the running one, which dispose never aborts",
  },
  {
    file: "packages/core/src/utils/internal/answers/getSecurityContextFingerprint.ts",
    find: "    guest,\n    impersonated,\n  ]);",
    replace: "    guest,\n  ]);",
    describes: "an impersonation keeping the user's session key",
  },
  {
    file: "packages/core/src/utils/internal/answers/getSecurityContextFingerprint.ts",
    find: "    principal.tenant,\n",
    replace: "",
    describes: "another tenant keeping the session key",
  },
  {
    file: "packages/core/src/utils/internal/sessions/SessionRecord.ts",
    find: "const requestKey = JSON.stringify([profile, forceRefresh]);",
    replace: "const requestKey = JSON.stringify([profile]);",
    describes:
      "a forced refresh joining a request that may answer a cached token",
  },
  {
    file: "packages/core/src/utils/internal/sessions/SessionRecord.ts",
    find: "    const refusal = this.#getSessionRefusal();\n\n    if (refusal !== null) {\n      this.#recordEvent(DIAGNOSTIC_TYPES.TOKEN_DISCARDED",
    replace:
      "    const refusal = null;\n\n    if (refusal !== null) {\n      this.#recordEvent(DIAGNOSTIC_TYPES.TOKEN_DISCARDED",
    describes:
      "a token that resolved after its session ended delivered to the old session's work",
  },
  {
    file: "packages/core/src/utils/internal/sessions/SessionRecord.ts",
    find: "      this.#recordEvent(DIAGNOSTIC_TYPES.TOKEN_RECEIVED, {\n        profile,\n        forceRefresh,\n      });",
    replace:
      "      this.#recordEvent(DIAGNOSTIC_TYPES.TOKEN_RECEIVED, {\n        profile,\n        forceRefresh,\n        value: accepted.value,\n      });",
    describes: "a token's value reaching diagnostics (release gate 5)",
  },
  {
    file: "packages/core/src/utils/internal/answers/parseSessionAnswer.ts",
    find: 'if (typeof guest !== "boolean" || typeof impersonated !== "boolean") {',
    replace: "if (false) {",
    describes: "an answer without its guest and impersonated flags accepted",
  },
  {
    file: "packages/core/src/utils/common/copyFrozen.ts",
    find: "return Object.freeze(copied);",
    replace: "return copied;",
    describes: "published user data left mutable",
  },
  {
    file: "packages/adapters/firebase/src/utils/getSessionIdToken.ts",
    find: "if (user === null || !isSessionUser(user, session)) {",
    replace: "if (user === null) {",
    describes: "another Firebase user's ID token delivered to the session",
  },
  {
    file: "packages/adapters/supabase/src/utils/constants/supabase.ts",
    find: 'Object.freeze({ scope: "local" })',
    replace: 'Object.freeze({ scope: "global" })',
    describes: "a sign-out ending the user's sessions on every device",
  },
  {
    file: "packages/adapters/supabase/src/utils/signOutSession.ts",
    find: "if (await holdsSession(sdk, session)) {",
    replace: "if (true) {",
    describes:
      "a sign-out whose server answer failed rejecting, although the device is signed out",
  },
  {
    file: "packages/adapters/supabase/src/utils/signOutSession.ts",
    find: "if (await holdsSession(sdk, session)) {",
    replace: "if (false) {",
    describes:
      "a sign-out that left the session on the device answered as completed",
  },
  {
    file: "packages/adapters/supabase/src/utils/SessionReads.ts",
    find: "if (signal.aborted && change === this.#changes) {",
    replace: "if (false) {",
    describes: "a session answered after the timeout that nobody is shown",
  },
  {
    file: "packages/adapters/supabase/src/utils/SessionReads.ts",
    find: "if (signal.aborted && change === this.#changes) {",
    replace: "if (signal.aborted) {",
    describes: "a late read bringing back somebody who has signed out since",
  },
  {
    file: "packages/adapters/supabase/src/supabase.ts",
    find: "          reads.noteChange();\n          data.subscription",
    replace: "          data.subscription",
    describes: "a late read of supabase-js pushed after dispose",
  },
  {
    file: "packages/adapters/supabase/src/utils/holdsSession.ts",
    find: "    return true;",
    replace: "    return false;",
    describes:
      "a session taken for signed out because supabase-js could not say whom it holds",
  },
  {
    file: "packages/adapters/better-auth/src/utils/isSessionUser.ts",
    find: "  data.user.id === principal.subject &&\n",
    replace: "",
    describes: "an ending signing out another user's Better Auth session",
  },
  {
    file: "packages/adapters/better-auth/src/utils/isAnsweredSessionState.ts",
    find: "(value.error === null || isUnauthorizedError(value.error))",
    replace: "true",
    describes: "a failed fetch's stale data published as the session",
  },
  {
    file: "packages/adapters/http/src/utils/getSessionToken.ts",
    find: "if (subject !== principal.subject) {",
    replace: "if (false) {",
    describes:
      "a backend token minted for whoever is signed in now delivered to another session",
  },
  {
    file: "packages/adapters/auth0-react-native/src/utils/getSessionAccessToken.ts",
    find: "if (forceRefresh || !caches.isOwnedBy(cache, login)) {",
    replace: "if (forceRefresh) {",
    describes: "an API token another login cached answered to the next one",
  },
  {
    file: "packages/browser/src/crossTab.ts",
    find: "channel.postMessage(INVALIDATION_MESSAGE);",
    replace: "channel.postMessage(session.get());",
    describes:
      "a tab telling other tabs who is signed in instead of asking them to read",
  },
  {
    file: "packages/server/src/getSessionHydration.ts",
    find: '  if (state.status === "unavailable") {\n    return UNAVAILABLE_HYDRATION;\n  }\n',
    replace: "",
    describes: "a request that could not be read hydrated as signed out",
  },
  {
    file: "packages/server/src/getRequestSession.ts",
    find: "    headers: new Headers(responseHeaders),\n",
    replace:
      '    headers: anchor.session.get().status === "unavailable" ? new Headers() : new Headers(responseHeaders),\n',
    describes:
      "a cookie the provider rotated before its read failed lost from the response",
  },
  {
    file: "packages/core/src/utils/internal/runtime/SessionRuntime.ts",
    find: '  #handlePush(answer: SessionAnswer<TUser>) {\n    if (this.#phase.phase === "DISPOSED") {\n      this.#recordIgnoredCallback("session");\n\n      return;\n    }\n',
    replace: "  #handlePush(answer: SessionAnswer<TUser>) {\n",
    describes:
      "an answer pushed into a start that is over recorded as if it counted (invariant 5)",
  },
  {
    file: "packages/core/src/utils/common/ValueStore.ts",
    find: "if (snapshot !== this.#snapshot) {",
    replace: "if (false) {",
    describes:
      "a listener hearing one state twice after a newer one (invariant 6)",
  },
  {
    file: "packages/core/src/utils/internal/sessions/SessionRecord.ts",
    find: "    ending?.controller.abort();\n",
    replace: "",
    describes:
      "an ending of a replaced session never told to stop (invariant 7)",
  },
  {
    file: "packages/core/src/utils/internal/sessions/SessionRecord.ts",
    find: 'return state.state === "ENDING" && state.ending === ending;',
    replace: "return true;",
    describes: "an ending of A signing out B (invariant 7)",
  },
  {
    file: "packages/core/src/utils/internal/sessions/SessionRecord.ts",
    find: '    if (state.state === "CLOSED") {\n      return Promise.resolve(NOT_APPLICABLE_END_RESULT);\n    }\n',
    replace: "",
    describes:
      "a stale reference ending whoever the provider holds now (invariant 8)",
  },
  {
    file: "packages/core/src/utils/internal/sessions/SessionRecord.ts",
    find: '    if (state.state === "CLOSED") {\n      return state.error;\n    }\n',
    replace: "",
    describes:
      "a stale reference minting for whoever the provider holds now (invariant 8)",
  },
  {
    file: "packages/core/src/mock/createMockAdapter.ts",
    find: "if (!holdsSession(provider.answer, request.session)) {",
    replace: 'if (provider.answer.status === "signed-out") {',
    describes: "the mock minting for whoever it holds now (invariant 3)",
  },
  {
    file: "packages/core/src/utils/internal/runtime/SessionRuntime.ts",
    find: "      this.#repeatRunningRead();\n",
    replace: "",
    describes: "somebody who signs in while a session ends never seen",
  },
  {
    file: "packages/core/src/utils/internal/runtime/SessionRuntime.ts",
    find: "this.#scheduleRead(read.waiters.splice(0));",
    replace: "this.#scheduleRead([]);",
    describes: "a sync() resolving before who signed in is known",
  },
  {
    file: "packages/core/src/utils/internal/sessions/SessionRecord.ts",
    find: "    if (ending.settled) {\n      this.#handleLateEnding();\n",
    replace: "    if (ending.settled) {\n",
    describes:
      "a sign-out that completes late leaving the person signed in on the screen",
  },
  {
    file: "packages/core/src/utils/internal/runtime/SessionRuntime.ts",
    find: "this.#record === null && this.#activeRead === null",
    replace: "this.#record === null",
    describes:
      "a read that saw the next person, whom a late ending took along, believed",
  },
  {
    file: "packages/core/src/utils/internal/sessions/SessionRecord.ts",
    find: 'if (this.#state.state === "ENDING") {\n      return;\n    }\n\n    this.#onLate',
    replace: "this.#onLate",
    describes: "a late ending asking the provider although the next one will",
  },
  {
    file: "packages/core/src/utils/internal/runtime/SessionRuntime.ts",
    find: "    if (this.#record === null && this.#activeRead === null) {\n      return;\n    }\n\n    this.#scheduleRead([]);",
    replace: "    this.#scheduleRead([]);",
    describes: "an ordinary sign-out asking the provider again",
  },
  {
    file: "packages/core/src/utils/internal/sessions/SessionRecord.ts",
    find: '} else if (result.local === "completed") {\n      this.#handleLateEnding();\n    }',
    replace: "}",
    describes: "a sign-out that took the next person along never noticed",
  },
  {
    file: "packages/core/src/utils/internal/runtime/SessionRuntime.ts",
    find: "    for (const waiter of this.#nextReadWaiters ?? []) {\n      waiter.reject(failure);\n    }\n",
    replace: "",
    describes: "a sync() made while a failing start opened waiting for ever",
  },
  {
    file: "packages/core/src/utils/internal/runtime/SessionRuntime.ts",
    find: "if (!this.#isDisposed()) {\n        continue;",
    replace: "if (true) {\n        continue;",
    describes: "a hint that disposes the Anchor staying installed",
  },
  {
    file: "packages/core/src/utils/internal/runtime/SessionRuntime.ts",
    find: "if (this.#activeRead !== null) {\n      this.#activeRead.waiters.push(...waiters);",
    replace: "if (false) {\n      this.#activeRead.waiters.push(...waiters);",
    describes: "two first reads at once",
  },
  {
    file: "packages/core/src/utils/internal/runtime/SessionRuntime.ts",
    find: 'return this.#phase.phase === "OPEN" && this.#committed === revision;',
    replace: "return this.#committed === revision;",
    describes: "a state that changes after the end",
  },
  {
    file: "packages/core/src/utils/internal/runtime/SessionRuntime.ts",
    find: '    this.#publishState(Object.freeze({ status: "unavailable", error }), {',
    replace: "    this.#publishState(SIGNED_OUT_SESSION_STATE, {",
    describes: "somebody signed out because the provider cannot be reached",
  },
  {
    file: "packages/core/src/utils/internal/runtime/SessionRuntime.ts",
    find: '      this.#store.get().status === "initializing" ||\n',
    replace: "      true ||\n",
    describes: "a failed read taking a session away",
  },
  {
    file: "packages/core/src/utils/internal/runtime/SessionRuntime.ts",
    find: "      queued.push(...read.waiters);\n",
    replace: "",
    describes: "a sync() that dispose leaves waiting",
  },
  {
    file: "packages/core/src/utils/internal/runtime/SessionRuntime.ts",
    find: "const waiting = this.#nextReadWaiters ?? [];",
    replace: "const waiting = [];",
    describes: "a sync() from inside of open waiting for ever",
  },
  {
    file: "packages/core/src/utils/internal/sessions/TokenRequest.ts",
    find: "    if (this.#waiters.size > 0) {\n      this.#onWaiterReleased();\n\n      return;\n    }\n",
    replace: "",
    describes: "one caller that stops waiting ending the token of the others",
  },
  {
    file: "packages/core/src/utils/internal/sessions/getOperationError.ts",
    find: "  SESSION_CHANGED: true,\n",
    replace: "",
    describes: "an adapter's SESSION_CHANGED reported as a failed token",
  },
  {
    file: "packages/core/src/utils/internal/runtime/SessionRuntime.ts",
    find: "    this.#markReadSettled(read);\n\n    if (this.#activeRead === read) {",
    replace:
      "    this.#markReadSettled(read);\n    this.#revision += 1;\n    read.revision = this.#revision;\n\n    if (this.#activeRead === read) {",
    describes: "a read counting from when it lands (invariant 1)",
  },
  {
    file: "packages/core/src/utils/internal/sessions/SessionRecord.ts",
    find: '      this.#state = { state: "CLOSED", error };\n      this.#rejectPendingTokens(error);\n',
    replace: "",
    describes: "a replaced session going on with its work (invariant 2)",
  },
  {
    file: "packages/core/src/utils/internal/answers/getSecurityContextFingerprint.ts",
    find: "    context,\n    guest,\n",
    replace: "    guest,\n",
    describes: "another organization keeping the session key (invariant 4)",
  },
  {
    file: "packages/core/src/utils/internal/runtime/SessionRuntime.ts",
    find: '    this.#phase = { phase: "DISPOSED", session };\n',
    replace: "",
    describes: "a disposed Anchor listening on (invariant 5)",
  },
  {
    file: "packages/core/src/utils/internal/runtime/SessionRuntime.ts",
    find: "      this.#recordEvent({ type: DIAGNOSTIC_TYPES.READ_SUPERSEDED });\n    }\n",
    replace:
      "      this.#recordEvent({ type: DIAGNOSTIC_TYPES.READ_SUPERSEDED });\n\n      if (read.revision === 1) {\n        this.#scheduleRead([]);\n      }\n    }\n",
    describes: "a stale answer asking the provider again (invariant 9)",
  },
  {
    file: "packages/core/src/utils/internal/sessions/SessionRecord.ts",
    find: "const requestKey = JSON.stringify([profile, forceRefresh]);",
    replace:
      "const requestKey = JSON.stringify([profile, forceRefresh, this.#pendingTokens.size]);",
    describes: "each caller minting a token of its own",
  },
  {
    file: "packages/core/src/utils/Anchor.ts",
    find: '        this.#lifecycle = { state: "IDLE" };\n',
    replace: "",
    describes: "a failed start that can never be tried again",
  },
  {
    file: "packages/core/src/utils/internal/runtime/SessionRuntime.ts",
    find: '    this.#removeHints();\n    this.#phase = { phase: "DISPOSED", session: null };\n',
    replace:
      '    this.#removeHints();\n    this.#store.set(SIGNED_OUT_SESSION_STATE);\n    this.#phase = { phase: "DISPOSED", session: null };\n',
    describes: "somebody signed out because the adapter could not open",
  },
  {
    file: "packages/core/src/utils/internal/runtime/SessionRuntime.ts",
    find: "    this.#ready.reject(disposed);\n",
    replace: "",
    describes: "a start that dispose leaves waiting",
  },
  {
    file: "packages/core/src/utils/common/ValueStore.ts",
    find: "      isolate(listener);",
    replace: "      listener();",
    describes: "a listener that throws stopping the others",
  },
  {
    file: "packages/core/src/utils/internal/runtime/SessionRuntime.ts",
    find: 'if (result !== null && result.local === "completed") {',
    replace: 'if (result !== null && result.remote === "completed") {',
    describes:
      "somebody signed out on this device still shown, because the server said nothing",
  },
  {
    file: "packages/core/src/utils/internal/runtime/SessionRuntime.ts",
    find: 'if (this.#store.get().status === "signed-out") {',
    replace: 'if (this.#store.get().status !== "signed-in") {',
    describes: "a first answer that nobody is signed in never told",
  },
  {
    file: "packages/core/src/utils/internal/runtime/SessionRuntime.ts",
    find: "    this.#startFirstRead(waiting);\n",
    replace: "",
    describes: "a start that never reads",
  },
  {
    file: "packages/core/src/utils/constants/states.ts",
    find: '  status: "initializing",',
    replace: '  status: "signed-out",',
    describes: "somebody whose session is still restored shown as signed out",
  },
  {
    file: "packages/core/src/utils/internal/runtime/SessionRuntime.ts",
    find: "if (isSameSessionState(current, next)) {",
    replace: "if (false) {",
    describes: "a change that changes nothing told to everybody",
  },
  {
    file: "packages/core/src/utils/internal/runtime/SessionRuntime.ts",
    find: "const identity = getSecurityContextFingerprint(answer);",
    replace:
      "const identity = getSecurityContextFingerprint(answer) + answer.status;",
    describes: "a step that the provider asks for replacing the session",
  },
  {
    file: "packages/core/src/utils/Anchor.ts",
    find: "  #getDiagnosticSnapshot(): AnchorSnapshot {\n",
    replace:
      "  #getDiagnosticSnapshot(): AnchorSnapshot {\n    this.start().catch(() => {});\n",
    describes: "looking at the diagnostics starting the Anchor",
  },
  {
    file: "packages/adapters/amplify/src/utils/handleAuthEvent.ts",
    find: "payload.event === REFRESH_FAILED_EVENT && !isSessionLost(payload)",
    replace: "false",
    describes: "a read for every failed refresh, without an end",
  },
  {
    file: "packages/adapters/amplify/src/utils/signOutSession.ts",
    find: "return heard.signedOut ? SIGNED_OUT_END_RESULT : UNKNOWN_END_RESULT;",
    replace: "return SIGNED_OUT_END_RESULT;",
    describes: "a sign-out that Amplify never confirmed called completed",
  },
  {
    file: "packages/adapters/amplify/src/utils/signOutSession.ts",
    find: "if (!heard.signedOut && !(await holdsNobody(sdk))) {",
    replace: "if (!heard.signedOut) {",
    describes:
      "a sign-out of Amplify that cleared the tokens and threw before it said signedOut, rejecting",
  },
  {
    file: "packages/adapters/amplify/src/utils/signOutSession.ts",
    find: "if (!heard.signedOut && !(await holdsNobody(sdk))) {",
    replace: "if (!(await holdsNobody(sdk))) {",
    describes:
      "a sign-out of Amplify that said signedOut and threw, rejecting once somebody else is there",
  },
  {
    file: "packages/adapters/amplify/src/utils/signOutSession.ts",
    find: "if (!heard.signedOut && !(await holdsNobody(sdk))) {",
    replace: "if (false) {",
    describes: "a sign-out of Amplify that failed answered as completed",
  },
  {
    file: "packages/adapters/amplify/src/utils/holdsNobody.ts",
    find: "    return false;",
    replace: "    return true;",
    describes: "an Amplify that cannot say whom it holds taken for signed out",
  },
  {
    file: "packages/adapters/msal/src/utils/getTenant.ts",
    find: 'tenantId === "" || POLICY.test(tenantId) ? null : tenantId;',
    replace: 'tenantId === "" ? null : tenantId;',
    describes: "the policy of Azure AD B2C answered as the principal's tenant",
  },
  {
    file: "packages/adapters/msal/src/utils/getTenant.ts",
    find: "/^b2c_1/i",
    replace: "/^b2c/i",
    describes: "a tenant whose id begins with b2c taken for a policy",
  },
  {
    file: "packages/adapters/msal/src/utils/isTenantId.ts",
    find: "TENANT_ID.test(tenantId)",
    replace: 'tenantId !== "" && !TENANT_ID.test("")',
    describes: "the policy of Azure AD B2C taken for a guest's tenant",
  },
  {
    file: "packages/adapters/oidc/src/utils/UserRenewals.ts",
    find: "if (login !== undefined && this.#sdk.storeUser !== undefined) {",
    replace: "if (login === null && this.#sdk.storeUser !== undefined) {",
    describes:
      "a login thrown away because a renewal of the ended session replaced it",
  },
  {
    file: "packages/adapters/oidc/src/utils/UserRenewals.ts",
    find: "if (this.#loaded.at(-1) !== user) {",
    replace: "if (this.#loaded.at(-1) === user) {",
    describes: "the same user, who signed in again, never shown",
  },
  {
    file: "packages/adapters/auth0/src/utils/SessionMints.ts",
    find: "if (!isBack) {",
    replace: "if (isBack || !isBack) {",
    describes:
      "the same user, who signed in again, signed out by a late token response",
  },
  {
    file: "packages/adapters/auth0/src/utils/SessionMints.ts",
    find: "running.next = null;",
    replace: "",
    describes:
      "somebody who signed in again and out again brought back by a late token response",
  },
  {
    file: "packages/adapters/auth0/src/utils/SessionMints.ts",
    find: "if (!isAnswered) {",
    replace: "if (isAnswered && !isAnswered) {",
    describes: "a new login signed out because an older request was refused",
  },
  {
    file: "packages/adapters/better-auth/src/utils/EndedSession.ts",
    find: "this.#ids.add(data.session.id);",
    replace: "this.#ids = new Set([data.session.id]);",
    describes: "only the last of two ended sessions kept out",
  },
  {
    file: "packages/adapters/auth0/src/utils/SessionMints.ts",
    find: "!isSameIdToken(next, claims)",
    replace: "next !== undefined",
    describes: "a late token response that a read saw taken for a new login",
  },
  {
    file: "packages/adapters/oidc/src/utils/UserRenewals.ts",
    find: "find(({ ended }) => ended === null)",
    replace: "find(() => true)",
    describes: "a new login that shares the renewal of an ended session",
  },
  {
    file: "packages/adapters/oidc/src/utils/UserRenewals.ts",
    find: "current?.access_token !== user.access_token",
    replace: "current === user",
    describes: "whoever was stored after a late renewal removed with it",
  },
  {
    file: "packages/adapters/oidc/src/utils/UserRenewals.ts",
    find: "renewal.ended = renewal.ended ?? session;",
    replace: "renewal.ended = session;",
    describes: "a renewal that forgets which session ended first",
  },
  {
    file: "packages/adapters/oidc/src/utils/UserRenewals.ts",
    find: "        // The user could not be removed again, so what is there is read.\n        this.#onStaleSettled();",
    replace: "",
    describes: "a late user that could not be removed never looked at",
  },
  {
    file: "packages/adapters/keycloak/src/keycloak.ts",
    find: "      const handleLogin = () => {\n        progress.isLoggedOut = false;",
    replace: "      const handleLogin = () => {",
    describes: "a login after a sign-out thrown away by its first refresh",
  },
  {
    file: "packages/adapters/keycloak/src/keycloak.ts",
    find: "!progress.hasFailed || sdk.tokenParsed === undefined",
    replace: "!progress.hasFailed",
    describes: "somebody signed out because Keycloak could not be reached",
  },
  {
    file: "packages/adapters/workos/src/utils/TokenRequests.ts",
    find: "if (this.#holds(ended)) {",
    replace: "if (this.#sdk !== null) {",
    describes: "a late WorkOS request that signs out whoever is there",
  },
  {
    file: "packages/adapters/workos/src/utils/TokenRequests.ts",
    find: "    this.#running.delete(running);\n    this.#onStaleSettled();",
    replace: "    this.#running.delete(running);",
    describes: "what a late WorkOS request left never looked at",
  },
  {
    file: "packages/adapters/okta/src/utils/isStranded.ts",
    find: "(accessToken === undefined || idToken === undefined)",
    replace: "accessToken === undefined",
    describes: "an Okta login without its ID token taken for a whole one",
  },
  {
    file: "packages/adapters/clerk/src/utils/signOutSession.ts",
    find: "  refusals.session = null;\n",
    replace: "",
    describes: "a session that Clerk has signed out remembered as refused",
  },
  {
    file: "packages/adapters/firebase/src/utils/pushSessionAnswer.ts",
    find: "  } catch {\n    observer.invalidate();\n  }",
    replace: "  } finally {\n    observer.invalidate();\n  }",
    describes: "a user mapper that throws reaching Firebase",
  },
  {
    file: "packages/adapters/firebase-react-native/src/utils/signOutSession.ts",
    find: "if (!isSessionUser(sdk.currentUser, session)) {",
    replace: "if (false) {",
    describes:
      "a sign-out of A ending B, who signed in while the native SDK was asked",
  },
  {
    file: "packages/adapters/firebase-react-native/src/utils/signOutSession.ts",
    find: "if ((await getNativeSubject(user)) !== session.principal.subject) {",
    replace: "if (false) {",
    describes: "a sign-out of A ending whoever the native SDK holds",
  },
  {
    file: "packages/adapters/firebase-node/src/utils/isSignedOutError.ts",
    find: "(error.code === ARGUMENT_ERROR_CODE &&\n      error.message.includes(CREDENTIAL_NAMES[credential]))",
    replace: "error.code === ARGUMENT_ERROR_CODE",
    describes: "somebody signed out because Google's keys could not be fetched",
  },
  {
    file: "packages/adapters/firebase-node/src/utils/getVerifiedToken.ts",
    find: "sdk.verifySessionCookie(value, checkRevoked)",
    replace: "sdk.verifySessionCookie(value, false)",
    describes: "a revoked session cookie accepted",
  },
  {
    file: "packages/adapters/supabase/src/utils/pushSessionAnswer.ts",
    find: "  } catch {\n    observer.invalidate();\n  }",
    replace: "  } finally {\n    observer.invalidate();\n  }",
    describes:
      "a user mapper that throws failing the application's own sign-in",
  },
  {
    file: "packages/adapters/supabase-node/src/utils/getServerUser.ts",
    find: "if (!(error instanceof Error) || !isSignedOutError(error)) {",
    replace: "if (true) {",
    describes:
      "an ended session unavailable for a client created with throwOnError",
  },
  {
    file: "packages/adapters/supabase-node/src/utils/getServerUser.ts",
    find: "if (error !== null && !isSignedOutError(error)) {",
    replace: "if (false) {",
    describes: "a request signed out because Supabase could not be reached",
  },
  {
    file: "packages/adapters/http/src/utils/getSessionToken.ts",
    find: "(tenant !== undefined && tenant !== principal.tenant) ||",
    replace: "false ||",
    describes: "a backend token of another tenant delivered to the session",
  },
  {
    file: "packages/adapters/auth0/src/utils/SessionMints.ts",
    find: "        this.#onSessionLost();\n",
    replace: "",
    describes: "somebody whom auth0-spa-js signed out still shown",
  },
  {
    file: "packages/adapters/auth0/src/utils/SessionMints.ts",
    find: "    await this.#sdk.logout({ openUrl: () => {} });\n",
    replace: "",
    describes: "a late token response bringing the ended login back",
  },
  {
    file: "packages/adapters/auth0/src/utils/getSessionContext.ts",
    find: "...(act === undefined ? [] : [act]),",
    replace: "",
    describes: "another impersonator keeping the session key on Auth0",
  },
  {
    file: "packages/adapters/auth0-react-native/src/utils/signOutSession.ts",
    find: "if (await sdk.credentialsManager.hasValidCredentials()) {",
    replace: "if (false) {",
    describes: "a login the keychain kept called ended",
  },
  {
    file: "packages/adapters/auth0-react-native/src/utils/signOutSession.ts",
    find: `    ),
    sdk.credentialsManager.clearCredentials(),
  ]);`,
    replace: `    ),
  ]);
  await sdk.credentialsManager.clearCredentials();`,
    describes:
      "whoever logs in during a sign-out signed out with it (auth0-react-native)",
  },
  {
    file: "packages/adapters/better-auth/src/utils/EndedSession.ts",
    find: "data !== null && this.#ids.has(data.session.id) ? null : data",
    replace: "data",
    describes: "an ended Better Auth session answered again",
  },
  {
    file: "packages/adapters/better-auth/src/utils/getSettledSessionState.ts",
    find: "if (signal.aborted) {",
    replace: "if (false) {",
    describes: "a read that was given up leaving its listener",
  },
  {
    file: "packages/adapters/better-auth-node/src/utils/getServerSessionAnswer.ts",
    find: "if (!isUnauthorizedApiError(error)) {",
    replace: "if (false) {",
    describes: "a request signed out because Better Auth failed",
  },
  {
    file: "packages/adapters/better-auth-node/src/utils/getServerSessionAnswer.ts",
    find: "    appendHeaders(responseHeaders, getApiErrorHeaders(error));\n",
    replace: "",
    describes: "the cookie of a refused session never deleted",
  },
  {
    file: "packages/adapters/clerk/src/utils/signOutSession.ts",
    find: "    getRefusedSession(sdk, refusals.session) ??\n",
    replace: "",
    describes: "a sign-out that failed once impossible until a reload",
  },
  {
    file: "packages/adapters/clerk/src/utils/signOutSession.ts",
    find: "if (!isSessionUser(session, identity)) {",
    replace: "if (session === null) {",
    describes: "a sign-out of A ending B's Clerk session",
  },
  {
    file: "packages/adapters/clerk-node/src/utils/getServerSessionAnswer.ts",
    find: 'if (state.status === "signed-out" && !isSignedOutReason(state.reason)) {',
    replace: "if (false) {",
    describes: "a request signed out because Clerk could not tell",
  },
  {
    file: "packages/adapters/clerk-node/src/utils/getSessionAnswer.ts",
    find: "auth.actor?.sub ?? null,",
    replace: "null,",
    describes: "another impersonator keeping the session key on a Clerk server",
  },
  {
    file: "packages/adapters/workos/src/utils/signOutSession.ts",
    find: "    observer.session(SIGNED_OUT_ANSWER);\n",
    replace: "",
    describes:
      "a sign-out that waits for WorkOS leaving the person on the screen",
  },
  {
    file: "packages/adapters/workos/src/utils/signOutSession.ts",
    find: "  requests.noteEnded(session);\n",
    replace: "",
    describes: "a late WorkOS refresh signing the user back in",
  },
  {
    file: "packages/adapters/workos-node/src/utils/getServerSessionAnswer.ts",
    find: "if (!refresh.authenticated && refresh.retryable) {",
    replace: "if (false) {",
    describes: "a request signed out because WorkOS could not be reached",
  },
  {
    file: "packages/adapters/workos-node/src/utils/getServerSessionAnswer.ts",
    find: '    responseHeaders.append("set-cookie", getSessionCookieHeader(cookie, null));\n',
    replace: "",
    describes: "the cookie of a refused WorkOS session never deleted",
  },
  {
    file: "packages/adapters/authjs/src/utils/getCurrentSession.ts",
    find: "Object.keys(session).length === 0",
    replace: '!("user" in session)',
    describes: "a session without a user called signed out",
  },
  {
    file: "packages/adapters/authjs/src/utils/getCurrentSession.ts",
    find: "if (!response.ok) {",
    replace: "if (false) {",
    describes: "a failed session request read as an answer",
  },
  {
    file: "packages/adapters/msal/src/utils/getSessionAccessToken.ts",
    find: "...(authority === null ? {} : { authority }),",
    replace: "",
    describes: "a guest session asking the home tenant for its token",
  },
  {
    file: "packages/adapters/msal/src/utils/getSessionAccessToken.ts",
    find: "forceRefresh && isFromCache(first)",
    replace: "false",
    describes: "a forced MSAL token answered from the cache",
  },
  {
    file: "packages/adapters/msal/src/msal.ts",
    find: "startUp.pending = undefined;",
    replace: "",
    describes: "a cancelled login redirect keeping every later login out",
  },
  {
    file: "packages/adapters/oidc/src/utils/UserRenewals.ts",
    find: "    await this.#sdk.removeUser();\n",
    replace: "",
    describes: "a late OpenID Connect renewal signing the user back in",
  },
  {
    file: "packages/adapters/oidc/src/utils/UserRenewals.ts",
    find: "if (shared !== undefined) {",
    replace: "if (false) {",
    describes: "one refresh token spent twice",
  },
  {
    file: "packages/adapters/keycloak/src/keycloak.ts",
    find: "        if (progress.isLoggedOut) {\n          sdk.clearToken();",
    replace: "        if (false) {\n          sdk.clearToken();",
    describes: "a late Keycloak refresh signing the user back in",
  },
  {
    file: "packages/adapters/keycloak/src/keycloak.ts",
    find: "!progress.hasFailed || sdk.tokenParsed === undefined",
    replace: "true",
    describes: "stored Keycloak tokens never found after an offline start",
  },
  {
    file: "packages/adapters/keycloak/src/keycloak.ts",
    find: "if (progress.isRestoring) {",
    replace: "if (false) {",
    describes: "somebody signed out while Keycloak still looks for the login",
  },
  {
    file: "packages/adapters/okta/src/okta.ts",
    find: "if (authState.error !== undefined) {",
    replace: "if (false) {",
    describes: "a read for every failure of transformAuthState, without an end",
  },
  {
    file: "packages/adapters/okta/src/utils/isStranded.ts",
    find: "refreshToken !== undefined &&",
    replace: "false &&",
    describes: "a session whose Okta tokens expired offline lost for good",
  },
  {
    file: "packages/adapters/okta/src/utils/isRenewalAllowed.ts",
    find: "tokenManager.autoRenew !== false",
    replace: "true",
    describes: "a read renewing although the application switched it off",
  },
  {
    file: "packages/adapters/okta/src/utils/getObservedAnswer.ts",
    find: "    holdsUsableTokens(sdk, authState)\n",
    replace: "    false\n",
    describes: "a transformAuthState that refuses the user ignored",
  },
  {
    file: "packages/react/src/hooks/internal/useObservableValue.ts",
    find: "() => memo.getSelection(getServerSnapshot()),",
    replace: "() => memo.getSelection(value.get()),",
    describes:
      "a server render that knows the session before the page does (React)",
  },
  {
    file: "packages/react/src/hooks/internal/SelectionMemo.ts",
    find: "if (this.#memo !== null && Object.is(this.#memo.snapshot, snapshot)) {",
    replace: "if (this.#memo !== null) {",
    describes: "a selection of the person from before (React)",
  },
  {
    file: "packages/vue/src/composables/internal/useObservableValue.ts",
    find: "onMounted(() => scope?.run(follow));",
    replace: "onMounted(follow);",
    describes:
      "a shared composable that stops with the component that called first (Vue)",
  },
  {
    file: "packages/vue/src/composables/internal/useObservableValue.ts",
    find: "        );\n        snapshot.value = current.get();\n",
    replace: "        );\n",
    describes: "a component that never shows the session it mounted with (Vue)",
  },
  {
    file: "packages/solid/src/primitives/internal/useObservableValue.ts",
    find: "    setSnapshot(() => observable().get());\n",
    replace: "",
    describes: "a component that finds initializing in its own onMount (Solid)",
  },
  {
    file: "packages/solid/src/primitives/internal/useObservableValue.ts",
    find: "onCleanup(current.subscribe(() => setSnapshot(() => current.get())));",
    replace: "current.subscribe(() => setSnapshot(() => current.get()));",
    describes: "a subscription that outlives its component (Solid)",
  },
  {
    file: "packages/devtools/src/hooks/useResize.ts",
    find: "    Math.round(\n      Math.min(Math.max(value, MIN_SIZE), getAvailableSpace() - EDGE_MARGIN),\n    );",
    replace:
      "    Math.min(Math.max(value, MIN_SIZE), getAvailableSpace() - EDGE_MARGIN);",
    describes: "a panel size that the next visit forgets",
  },
  {
    file: "packages/core/src/utils/internal/runtime/SessionRuntime.ts",
    find: "      !isStructurallyEqual(principal, shown.principal)\n",
    replace: "      false\n",
    describes:
      "somebody staying on the screen while the provider holds somebody else whom nobody can read",
  },
  {
    file: "packages/core/src/utils/internal/runtime/SessionRuntime.ts",
    find: "      !isStructurallyEqual(principal, shown.principal)\n",
    replace: "      true\n",
    describes:
      "a session lost because of one answer about the same person that nobody can read",
  },
  {
    file: "packages/core/src/utils/internal/runtime/SessionRuntime.ts",
    find: "      revision >= named.revision ||\n",
    replace: "      true ||\n",
    describes:
      "an older read showing somebody after a push named somebody else",
  },
  {
    file: "packages/core/src/utils/internal/runtime/SessionRuntime.ts",
    find: "      isStructurallyEqual(answer.principal, named.principal)\n",
    replace: "      false\n",
    describes:
      "an older read of the same person dropped because of a push that nobody can read",
  },
  {
    file: "packages/core/src/utils/internal/runtime/SessionRuntime.ts",
    find: `        !this.#isLatestCommit(revision) ||
        this.#commitNamed(answer, revision)
`,
    replace: "        !this.#isLatestCommit(revision)\n",
    describes:
      "somebody shown although the provider named another one while they came",
  },
  {
    file: "packages/core/src/utils/internal/runtime/SessionRuntime.ts",
    find: `    if (previous.isEnding()) {
      this.#replacedEndings.add(previous);
    }

    previous.close(
      new AnchorError({
        code: "SESSION_CHANGED",
        message: "The session was replaced or ended.",
      }),
    );
`,
    replace: `    previous.close(
      new AnchorError({
        code: "SESSION_CHANGED",
        message: "The session was replaced or ended.",
      }),
    );

    if (previous.isEnding()) {
      this.#replacedEndings.add(previous);
    }
`,
    describes: "a dispose while a session is replaced losing its ending",
  },
  {
    file: "packages/core/src/utils/internal/runtime/SessionRuntime.ts",
    find: "    if (revision < this.#committed) {\n      return;\n    }\n",
    replace: "",
    describes: "somebody newer hidden by an older answer that nobody can read",
  },
  {
    file: "packages/core/src/utils/internal/runtime/SessionRuntime.ts",
    find: '    if (this.#store.get().status === "unavailable") {\n      return;\n    }\n',
    replace: "",
    describes: "an unavailable session published again and again",
  },
  {
    file: "packages/core/src/utils/internal/answers/getNamedPrincipal.ts",
    find: 'answer.status === "signed-in" || answer.status === "action-required"',
    replace: "true",
    describes: "somebody hidden by an answer that proves nothing",
  },
  {
    file: "packages/core/src/utils/internal/answers/parseSessionAnswer.ts",
    find: '      "READ_FAILED",\n',
    replace: '      "INVALID_ANSWER",\n',
    describes: "a mapper of the application that throws blamed on the adapter",
  },
  {
    file: "packages/adapters/amplify/src/utils/getSessionAnswer.ts",
    find: "    get user() {\n      return mapUser(session.user);\n    },\n",
    replace: "    user: mapUser(session.user),\n",
    describes:
      "a mapper that throws keeping the person from before on the screen (amplify)",
  },
  {
    file: "packages/adapters/auth0-react-native/src/utils/getSessionAnswer.ts",
    find: "    get user() {\n      return mapUser(user);\n    },\n",
    replace: "    user: mapUser(user),\n",
    describes:
      "a mapper that throws keeping the person from before on the screen (auth0-react-native)",
  },
  {
    file: "packages/adapters/auth0/src/utils/getSessionAnswer.ts",
    find: "    get user() {\n      return mapUser(claims);\n    },\n",
    replace: "    user: mapUser(claims),\n",
    describes:
      "a mapper that throws keeping the person from before on the screen (auth0)",
  },
  {
    file: "packages/adapters/authjs/src/utils/getSessionAnswer.ts",
    find: "    get user() {\n      return mapUser(session);\n    },\n",
    replace: "    user: mapUser(session),\n",
    describes:
      "a mapper that throws keeping the person from before on the screen (authjs)",
  },
  {
    file: "packages/adapters/better-auth/src/utils/getSessionAnswer.ts",
    find: "    get user() {\n      return mapUser(data.user);\n    },\n",
    replace: "    user: mapUser(data.user),\n",
    describes:
      "a mapper that throws keeping the person from before on the screen (better-auth)",
  },
  {
    file: "packages/adapters/clerk/src/utils/getSessionAnswer.ts",
    find: "    get user() {\n      return mapUser(session.user);\n    },\n",
    replace: "    user: mapUser(session.user),\n",
    describes:
      "a mapper that throws keeping the person from before on the screen (clerk)",
  },
  {
    file: "packages/adapters/firebase-react-native/src/utils/getSessionAnswer.ts",
    find: "    get user() {\n      return mapUser(user);\n    },\n",
    replace: "    user: mapUser(user),\n",
    describes:
      "a mapper that throws keeping the person from before on the screen (firebase-react-native)",
  },
  {
    file: "packages/adapters/firebase/src/utils/getSessionAnswer.ts",
    find: "    get user() {\n      return mapUser(user);\n    },\n",
    replace: "    user: mapUser(user),\n",
    describes:
      "a mapper that throws keeping the person from before on the screen (firebase)",
  },
  {
    file: "packages/adapters/keycloak/src/utils/getSessionAnswer.ts",
    find: "    get user() {\n      return mapUser(claims);\n    },\n",
    replace: "    user: mapUser(claims),\n",
    describes:
      "a mapper that throws keeping the person from before on the screen (keycloak)",
  },
  {
    file: "packages/adapters/msal/src/utils/getSessionAnswer.ts",
    find: "    get user() {\n      return mapUser(account);\n    },\n",
    replace: "    user: mapUser(account),\n",
    describes:
      "a mapper that throws keeping the person from before on the screen (msal)",
  },
  {
    file: "packages/adapters/oidc/src/utils/getSessionAnswer.ts",
    find: "    get user() {\n      return mapUser(profile);\n    },\n",
    replace: "    user: mapUser(profile),\n",
    describes:
      "a mapper that throws keeping the person from before on the screen (oidc)",
  },
  {
    file: "packages/adapters/okta/src/utils/getSessionAnswer.ts",
    find: "    get user() {\n      return mapUser(claims);\n    },\n",
    replace: "    user: mapUser(claims),\n",
    describes:
      "a mapper that throws keeping the person from before on the screen (okta)",
  },
  {
    file: "packages/adapters/supabase/src/utils/getSessionAnswer.ts",
    find: "    get user() {\n      return mapUser(session.user);\n    },\n",
    replace: "    user: mapUser(session.user),\n",
    describes:
      "a mapper that throws keeping the person from before on the screen (supabase)",
  },
  {
    file: "packages/adapters/workos/src/utils/getSessionAnswer.ts",
    find: "    get user() {\n      return mapUser(user);\n    },\n",
    replace: "    user: mapUser(user),\n",
    describes:
      "a mapper that throws keeping the person from before on the screen (workos)",
  },
  {
    file: "packages/browser/src/crossTab.ts",
    find: 'previous.status === "initializing" && current.key === null',
    replace: 'previous.status === "initializing"',
    describes: "a tab that comes back from a login page and tells nobody",
  },
  {
    file: "packages/browser/src/crossTab.ts",
    find: 'previous.status === "initializing" && current.key === null',
    replace: "false",
    describes:
      "every tab that opens waking the others, also when nobody is there",
  },
  {
    file: "packages/browser/src/crossTab.ts",
    find: "onLateEnd?.(tellOthers)",
    replace: "onLateEnd?.(() => {})",
    describes: "a sign-out that lands late and that no other tab hears of",
  },
  {
    file: "packages/browser/src/crossTab.ts",
    find: "      stopLateEnds?.();\n",
    replace: "",
    describes:
      "a tab that still listens for late ends after its hint was removed",
  },
  {
    file: "packages/browser/src/crossTab.ts",
    find: "      sync();\n",
    replace: "      sync();\n      tellOthers();\n",
    describes: "tabs that answer each other's messages for ever",
  },
  {
    file: "packages/core/src/utils/internal/runtime/SessionRuntime.ts",
    find: "    this.#lateEnds.set(this.#lateEnds.get() + 1);\n",
    replace: "",
    describes: "a sign-out that lands late and that no hint hears of",
  },
  {
    file: "packages/core/src/utils/internal/runtime/SessionRuntime.ts",
    find: "    if (this.#isDisposed()) {\n      return;\n    }\n\n    this.#lateEnds",
    replace: "    this.#lateEnds",
    describes: "a hint told of a sign-out that lands after dispose",
  },
];
