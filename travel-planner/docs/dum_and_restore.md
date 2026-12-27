1. Dump

```
mariadb-dump -u admin_user -p --single-transaction --routines --events travel_planner | gzip > travel_planner-$(date +%F).sql.gz
```

2. Restore

```
mariadb -u admin -p -e "CREATE DATABASE IF NOT EXISTS travel_planner CHARACTER SET utf8mb4" && gunzip -c travel_planner-2026-12-26.sql.gz | mariadb -u admin -p travel_planner
```
