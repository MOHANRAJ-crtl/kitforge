"""The normal harness ignores production settings. Mongo QA always gets a fresh namespace."""
from uuid import uuid4


def isolate_storage(env):
    for key in ("MONGO_URI", "MONGO_DB", "RENDER", "RENDER_GIT_COMMIT"):
        env.pop(key, None)
    uri = env.pop("KITFORGE_QA_MONGO_URI", None)
    if uri:
        env["MONGO_URI"] = uri
        # Atlas limits database names to 38 bytes on this cluster.
        env["MONGO_DB"] = "kitforge_qa_" + uuid4().hex[:24]
        print("Isolated MongoDB QA:", env["MONGO_DB"], flush=True)
