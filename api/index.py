from fastapi import FastAPI

app = FastAPI()

@app.get("/")
def home():
    return {"message": "MediMitra AI API is running"}
