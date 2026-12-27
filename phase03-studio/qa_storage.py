"""The normal harness ignores production settings. Mongo QA always gets a fresh namespace."""
from uuid import uuid4


def isolate_storage(env):
    for key in ("MONGO_URI", "MONGO_DB", "RENDER", "RENDER_GIT_COMMIT"):
        env.pop(key, None)
    uri = env.pop("KITFORGE_QA_MONGO_URI", None)
    if uri:
        env["MONGO_URI"] = uri
        env["MONGO_DB"] = "kitforge_qa_" + uuid4().hex
        print("Isolated MongoDB QA:", env["MONGO_DB"], flush=True)
