from contextlib import asynccontextmanager
from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

load_dotenv()

from db.seed import seed_database
from routes.api import router


@asynccontextmanager
async def lifespan(app: FastAPI):
    seed_database(force=False)
    yield


app = FastAPI(title="Piggyback API (Swiggy Campus Challenge)", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router)


@app.get("/health")
def health():
    return {"status": "ok", "service": "piggyback-backend"}
