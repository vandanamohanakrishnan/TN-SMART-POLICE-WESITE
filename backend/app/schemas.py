from pydantic import BaseModel, ConfigDict, Field

class LoginInput(BaseModel):
    username: str
    password: str

class StationCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    station_code: str = Field(min_length=3, max_length=40)
    name: str = Field(min_length=3, max_length=150)
    district_id: int
    address: str | None = None
