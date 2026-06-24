from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
from dotenv import load_dotenv
from app.routes.stats import router as stats_router

load_dotenv()

app = FastAPI(
    title="Auctio Analytics API",
    description="Microservicio de estadísticas para vendedores",
    version="1.0.0"
)

# Configurar CORS (en produccion limitar a la URL del frontend/backend)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Base de datos global
app.state.db = None

@app.on_event("startup")
async def startup_db_client():
    mongo_uri = os.getenv("MONGO_URI", "mongodb://localhost:27017/auctio")
    client = AsyncIOMotorClient(mongo_uri)
    app.state.db = client.get_database()
    print("Conectado a MongoDB desde Analytics Service")

@app.on_event("shutdown")
async def shutdown_db_client():
    app.state.db.client.close()
    print("Conexión a MongoDB cerrada")

# Registrar rutas
app.include_router(stats_router, prefix="/api/v1/stats", tags=["stats"])

@app.get("/health")
async def health_check():
    return {"status": "ok", "service": "analytics"}
