from fastapi import FastAPI

app = FastAPI()

@app.get("/")
@app.get("/api")
def home():
    return {"message": "MediMitra AI API is running"}
