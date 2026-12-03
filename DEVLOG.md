25-Aug-2026
ran `npx create-next-app@latest trace-lab`

26-Aug-2026
`createdb trace_lab`
`cp .env.local.example .env.local` -> to set my own env variables
`psql $DATABASE_URL -f db/schema.sql` -> didn't work, DATABASE_URL wasn't available in the console, fixed it by replacing DATABASE_URL with the actual url.
`npm test` -> didn't work, vitest wasn't getting the DATABASE_URL correctly from next.
fixed that in vitest.config.ts
Redhat is reporting a dependency problem with next@16.3.3
`npm audit` reports no vulnerabilities

31-Aug-2026
had an error with spaces in <tr> items, deleted them manually
this was a browser warning, all tests passed but the browser reported the html was invalid
added a guard to stop vitest from running tests against the development database
thought I was having a database problem but restarted the app and all clear.
we built workers in this iteration, who have no direct access to the .env.local
thus
"worker": "tsx --env-file=.env.local worker/index.ts"
not sure this is a best practice but it's working.
used extra tokens to solve the worker / .env.local issue
<remember> there's an issue with the UI not knowing that a worker has finished task, let's leave this for now and use a manual refresh.
3-Sep-2026
claude sonnet 5 now, it was 4.6 up until now.
8-Sep-2026
still getting an alert about the version of next, npm audit says all is ok
21-Sep-2026 made small aesthetic change
9-Oct-2026 made some fixes to solve vulnerabilities, tests pass and the program runs
12-Oct-2026
    eslint within @next is the source of the vulnerabilities, so we can leave it
3-Dec-2026 - set node 24 as standard and resolved all vulnerabilities
