from fastapi import FastAPI, Depends, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from sqlalchemy import func
from .config import settings
from .database import Base, engine, get_db
from .models import User, District, PoliceStation, AuditLog
from .schemas import LoginInput, StationCreate
from .security import verify_password, create_token, current_user, admin_user

Base.metadata.create_all(bind=engine)
app = FastAPI(title="TN Smart Police Portal API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[x.strip() for x in settings.cors_origins.split(",")],
    allow_credentials=True, allow_methods=["*"], allow_headers=["*"]
)

class ConnectionManager:
    def __init__(self):
        self.connections = []
    async def connect(self, ws: WebSocket):
        await ws.accept()
        self.connections.append(ws)
    def disconnect(self, ws: WebSocket):
        if ws in self.connections:
            self.connections.remove(ws)
    async def broadcast(self, message: dict):
        for ws in list(self.connections):
            try:
                await ws.send_json(message)
            except Exception:
                self.disconnect(ws)

manager = ConnectionManager()

@app.get("/health")
def health():
    return {"status": "ok", "mode": "college-demo", "government_connected": False}

@app.post("/api/auth/login")
def login(data: LoginInput, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.username == data.username, User.active == True).first()
    if not user or not verify_password(data.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Incorrect username or password")
    return {"access_token": create_token(user), "token_type": "bearer",
            "username": user.username, "role": user.role}

@app.get("/api/me")
def me(user: User = Depends(current_user)):
    return {"username": user.username, "role": user.role}

@app.get("/api/districts")
def districts(db: Session = Depends(get_db), user: User = Depends(current_user)):
    return [{"id": d.id, "name": d.name} for d in db.query(District).order_by(District.name).all()]

@app.get("/api/stations")
def stations(db: Session = Depends(get_db), user: User = Depends(current_user)):
    rows = db.query(PoliceStation, District).join(District).order_by(District.name, PoliceStation.name).all()
    return [{"id": s.id, "station_code": s.station_code, "name": s.name,
             "district": d.name, "district_id": d.id, "address": s.address,
             "record_type": s.record_type, "active": s.active} for s, d in rows]

@app.post("/api/stations")
async def add_station(data: StationCreate, db: Session = Depends(get_db),
                      user: User = Depends(admin_user)):
    if not db.query(District).filter(District.id == data.district_id).first():
        raise HTTPException(status_code=404, detail="District not found")
    if db.query(PoliceStation).filter(PoliceStation.station_code == data.station_code).first():
        raise HTTPException(status_code=409, detail="Station code already exists")
    station = PoliceStation(**data.model_dump(), record_type="DEMO")
    db.add(station)
    db.flush()
    db.add(AuditLog(username=user.username, action="CREATE", entity_type="PoliceStation",
                    entity_id=str(station.id)))
    db.commit()
    await manager.broadcast({"type": "station_created", "station_id": station.id})
    return {"message": "Demonstration station created", "id": station.id}

@app.get("/api/dashboard")
def dashboard(db: Session = Depends(get_db), user: User = Depends(current_user)):
    district_count = db.query(func.count(District.id)).scalar() or 0
    station_count = db.query(func.count(PoliceStation.id)).filter(PoliceStation.active == True).scalar() or 0
    demo_count = db.query(func.count(PoliceStation.id)).filter(PoliceStation.record_type == "DEMO").scalar() or 0
    by_district = db.query(District.name, func.count(PoliceStation.id)).outerjoin(
        PoliceStation, PoliceStation.district_id == District.id
    ).group_by(District.name).order_by(District.name).all()
    return {
        "state": "Tamil Nadu",
        "districts": district_count,
        "stations_in_database": station_count,
        "demo_stations": demo_count,
        "fir_count": None,
        "personnel_count": None,
        "case_count": None,
        "missing_person_count": None,
        "data_notice": "FIR, personnel, case and missing-person totals are not connected to official systems.",
        "stations_by_district": [{"district": n, "stations": c} for n, c in by_district],
        "data_mode": "DEMONSTRATION"
    }

@app.websocket("/ws/dashboard")
async def dashboard_ws(ws: WebSocket):
    await manager.connect(ws)
    try:
        while True:
            await ws.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(ws)
