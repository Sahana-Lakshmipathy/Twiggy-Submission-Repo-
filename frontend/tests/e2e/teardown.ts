import { execFileSync } from "node:child_process";
import { python } from "../../playwright.config";

const DROP = `
from sqlalchemy.schema import DropSchema
from app.config import get_settings
from app.db import get_engine
schema = get_settings().db_schema
assert schema.startswith("twiggy_test_")
with get_engine().begin() as connection:
    connection.execute(DropSchema(schema, cascade=True, if_exists=True))
`;

export default function dropTestSchema() {
  execFileSync(python, ["-c", DROP], { cwd: "../backend", stdio: "inherit" });
}
