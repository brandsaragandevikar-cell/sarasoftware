# Developer utility scripts

One-off maintenance and debugging scripts that used to live in the `backend/` root.
They are not part of the API build or the test suite.

Run them from the `backend/` folder so `.env` and `node_modules` are picked up, for example:

```powershell
node scripts/dev/check_db.js
```

Scripts that write data (`seed-*`, `update-categories`, `cleanup-*`, `test_upsert`, `test_update_import`)
change the database they point at. Check `DATABASE_URL` before running them.
