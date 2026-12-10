from app.config import settings
from app.database import Base, engine, SessionLocal
from app.models import User, District, PoliceStation
from app.security import hash_password

DISTRICTS = [
"Ariyalur", "Chengalpattu", "Chennai", "Coimbatore", "Cuddalore",
"Dharmapuri", "Dindigul", "Erode", "Kallakurichi", "Kancheepuram",
"Kanniyakumari", "Karur", "Krishnagiri", "Madurai", "Mayiladuthurai",
"Nagapattinam", "Namakkal", "Perambalur", "Pudukkottai", "Ramanathapuram",
"Ranipet", "Salem", "Sivaganga", "Tenkasi", "Thanjavur", "Theni",
"Thoothukudi", "Tiruchirappalli", "Tirunelveli", "Tirupathur", "Tiruppur",
"Tiruvallur", "Tiruvannamalai", "The Nilgiris", "Vellore", "Viluppuram",
"Virudhunagar", "Tiruvarur"
]

Base.metadata.create_all(bind=engine)
db = SessionLocal()
try:
    for name in DISTRICTS:
        if not db.query(District).filter_by(name=name).first():
            db.add(District(name=name))
    db.commit()

    if not db.query(User).filter_by(username="admin").first():
        db.add(User(username="admin", password_hash=hash_password(settings.admin_password), role="ADMIN"))
        db.commit()

    demo_stations = [
        ("DEMO-CHN-001", "Chennai Training Station (DEMO)", "Chennai"),
        ("DEMO-CBE-001", "Coimbatore Training Station (DEMO)", "Coimbatore"),
        ("DEMO-MDU-001", "Madurai Training Station (DEMO)", "Madurai"),
    ]
    for code, name, district_name in demo_stations:
        district = db.query(District).filter_by(name=district_name).first()
        if not db.query(PoliceStation).filter_by(station_code=code).first():
            db.add(PoliceStation(station_code=code, name=name, district_id=district.id,
                                 address="Fictional training record", record_type="DEMO"))
    db.commit()
    print("Database seeded. Login: admin (password from ADMIN_PASSWORD)")
finally:
    db.close()
