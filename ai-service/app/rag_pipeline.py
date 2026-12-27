import os
import fitz  # PyMuPDF
from pymongo import MongoClient
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_google_genai import GoogleGenerativeAIEmbeddings, ChatGoogleGenerativeAI
from pydantic import BaseModel, Field
from typing import List
from dotenv import load_dotenv

load_dotenv()

client = MongoClient(os.getenv("MONGO_URI"))
db = client[os.getenv("DB_NAME", "devtask_ai")]
chunks_collection = db["document_chunks"]

# 768-dimension embeddings matching your MongoDB vector_index
embeddings_model = GoogleGenerativeAIEmbeddings(
    model="models/text-embedding-004",
    google_api_key=os.getenv("GEMINI_API_KEY")
)

llm = ChatGoogleGenerativeAI(
    model="gemini-2.5-flash",
    google_api_key=os.getenv("GEMINI_API_KEY"),
    temperature=0.2
)

class GeneratedTask(BaseModel):
    title: str = Field(description="Concise study topic or activity title")
    description: str = Field(description="Clear study instructions based on the supplied material")
    acceptanceCriteria: List[str] = Field(description="Observable learning outcomes")
    priority: str = Field(description="LOW, MEDIUM, or HIGH, based on exam importance")
    storyPoints: int = Field(description="Estimated study sessions: 1, 2, 3, 5, or 8")

class TaskListResponse(BaseModel):
    tasks: List[GeneratedTask]

class QuizQuestion(BaseModel):
    question: str
    options: List[str]
    answer: str
    explanation: str

class QuizResponse(BaseModel):
    questions: List[QuizQuestion]

class Flashcard(BaseModel):
    front: str
    back: str

class FlashcardResponse(BaseModel):
    flashcards: List[Flashcard]

def extract_and_ingest_pdf(file_bytes: bytes, file_name: str, project_id: str) -> int:
    doc = fitz.open(stream=file_bytes, filetype="pdf")
    splitter = RecursiveCharacterTextSplitter(chunk_size=800, chunk_overlap=120)
    records = []

    for page_num, page in enumerate(doc, start=1):
        text = page.get_text("text").strip()
        if not text:
            continue
        chunks = splitter.split_text(text)
        for chunk in chunks:
            vector = embeddings_model.embed_query(chunk)
            records.append({
                "projectId": project_id,
                "fileName": file_name,
                "page": page_num,
                "text": chunk,
                "embedding": vector
            })

    if records:
        chunks_collection.insert_many(records)
    return len(records)

def retrieve_project_context(query: str, project_id: str, limit: int = 5):
    query_vector = embeddings_model.embed_query(query)
    pipeline = [
        {
            "$vectorSearch": {
                "index": "vector_index",
                "path": "embedding",
                "queryVector": query_vector,
                "numCandidates": 50,
                "limit": limit,
                "filter": {"projectId": project_id}
            }
        },
        {
            "$project": {
                "_id": 0,
                "text": 1,
                "fileName": 1,
                "page": 1,
                "score": {"$meta": "vectorSearchScore"}
            }
        }
    ]
    return list(chunks_collection.aggregate(pipeline))

def answer_project_query(question: str, project_id: str):
    docs = retrieve_project_context(question, project_id)
    if not docs:
        return {
            "answer": "Uploaded study material mein is question se judi jaankari nahi mili.",
            "sources": []
        }

    context_str = "\n\n".join(
        [f"[{d['fileName']} - Page {d['page']}]: {d['text']}" for d in docs]
    )
    prompt = f"""You are StudySathi AI, a supportive study assistant.
Answer the student's question strictly using the provided study material. Explain clearly, use simple language where helpful, and cite the file name and page number. Do not invent facts that are not in the material.

Context:
{context_str}

Question: {question}"""

    response = llm.invoke(prompt)
    sources = [{"fileName": d["fileName"], "page": d["page"]} for d in docs]
    return {"answer": response.content, "sources": sources}

def generate_structured_tasks(feature_prompt: str, project_id: str) -> dict:
    docs = retrieve_project_context(feature_prompt, project_id, limit=6)
    context_str = "\n\n".join([d["text"] for d in docs]) if docs else "No study material was provided."

    structured_llm = llm.with_structured_output(TaskListResponse)
    prompt = f"""Create a focused study plan with 3 to 5 actionable study activities based on the student's request and supplied material. Each activity should be concrete, realistic, and have clear learning outcomes.

Study Material Context:
{context_str}

Student Request: {feature_prompt}"""

    result = structured_llm.invoke(prompt)
    return result.model_dump()

def create_study_tool_output(action: str, topic: str, project_id: str) -> dict:
    """Create a summary, quiz, or flashcards only from uploaded material."""
    docs = retrieve_project_context(topic or "important study topics", project_id, limit=8)
    if not docs:
        return {"message": "Upload study material first.", "data": []}

    context = "\n\n".join([doc["text"] for doc in docs])
    if action == "summary":
        prompt = f"""Summarize the following study material for a student.
Use simple language, headings, and bullet points. Do not add facts outside the text.

Material:
{context}"""
        return {"message": "Summary created", "data": llm.invoke(prompt).content}

    if action == "quiz":
        structured_llm = llm.with_structured_output(QuizResponse)
        prompt = f"""Create 5 multiple-choice questions from this study material.
Each question needs exactly four options, the correct answer, and a short explanation.

Material:
{context}"""
        return {"message": "Quiz created", "data": structured_llm.invoke(prompt).model_dump()}

    if action == "flashcards":
        structured_llm = llm.with_structured_output(FlashcardResponse)
        prompt = f"""Create 8 concise question-and-answer flashcards from this study material.

Material:
{context}"""
        return {"message": "Flashcards created", "data": structured_llm.invoke(prompt).model_dump()}

    return {"message": "Unknown study tool", "data": []}
