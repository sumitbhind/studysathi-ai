from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from pydantic import BaseModel
from app.rag_pipeline import (
    extract_and_ingest_pdf,
    answer_project_query,
    generate_structured_tasks
)

app = FastAPI(title="DevTask AI RAG Service")

class QueryRequest(BaseModel):
    projectId: str
    question: str

class TaskGenRequest(BaseModel):
    projectId: str
    featurePrompt: str

class StudyToolRequest(BaseModel):
    projectId: str
    action: str
    topic: str = ""

@app.get("/health")
def health_check():
    return {"status": "Python RAG Service Running"}

@app.post("/ingest")
async def ingest_document(projectId: str = Form(...), file: UploadFile = File(...)):
    if not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only PDF files are supported.")
    file_bytes = await file.read()
    count = extract_and_ingest_pdf(file_bytes, file.filename, projectId)
    return {"status": "success", "fileName": file.filename, "chunksIndexed": count}

@app.post("/ask")
async def ask_ai(payload: QueryRequest):
    return answer_project_query(payload.question, payload.projectId)

@app.post("/generate-tasks")
async def create_ai_tasks(payload: TaskGenRequest):
    return generate_structured_tasks(payload.featurePrompt, payload.projectId)

@app.post("/study-tools")
async def study_tools(payload: StudyToolRequest):
    from app.rag_pipeline import create_study_tool_output
    return create_study_tool_output(payload.action, payload.topic, payload.projectId)
