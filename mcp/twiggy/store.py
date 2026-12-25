"""Storage for the OAuth sign-in. One JSON document per key, written only if its version is unchanged.

DynamoDB when TABLE_NAME is set (Lambda), otherwise in memory (local runs and tests).
"""

import json
import os
import threading
import time


class MemoryStore:
    def __init__(self):
        self._rows, self._lock = {}, threading.Lock()

    def get(self, key):
        body, version, expires = self._rows.get(key, (None, 0, 0))
        return (json.loads(body), version) if body and expires > time.time() else (None, 0)

    def put(self, key, doc, version, expires) -> bool:
        with self._lock:
            if self._rows.get(key, (None, 0, 0))[1] != version:
                return False
            self._rows[key] = (json.dumps(doc), version + 1, expires)
            return True


class DynamoStore:
    """Table with partition key `pk` (string) and TTL attribute `expires`."""

    def __init__(self, table_name):
        import boto3

        self._table = boto3.resource("dynamodb").Table(table_name)

    def get(self, key):
        item = self._table.get_item(Key={"pk": key}, ConsistentRead=True).get("Item")
        # DynamoDB can take days to remove expired items, so expiry is checked here too.
        if not item or item["expires"] <= time.time():
            return None, 0
        return json.loads(item["doc"]), int(item["version"])

    def put(self, key, doc, version, expires) -> bool:
        item = {"pk": key, "doc": json.dumps(doc), "version": version + 1, "expires": int(expires)}
        condition = (
            {"ConditionExpression": "version = :v", "ExpressionAttributeValues": {":v": version}}
            if version
            else {"ConditionExpression": "attribute_not_exists(pk)"}
        )
        try:
            self._table.put_item(Item=item, **condition)
            return True
        except self._table.meta.client.exceptions.ConditionalCheckFailedException:
            return False


def make_store():
    table = os.environ.get("TABLE_NAME")
    return DynamoStore(table) if table else MemoryStore()


store = make_store()
