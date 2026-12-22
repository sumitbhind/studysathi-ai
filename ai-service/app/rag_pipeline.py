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
    title: str = Field(description="Concise technical task title")
    description: str = Field(description="Implementation details based on project docs")
    acceptanceCriteria: List[str] = Field(description="List of testable acceptance criteria")
    priority: str = Field(description="LOW, MEDIUM, or HIGH")
    storyPoints: int = Field(description="Estimated effort (1, 2, 3, 5, 8)")

class TaskListResponse(BaseModel):
    tasks: List[GeneratedTask]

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
            "answer": "Is project ke uploaded documents mein isse judi koi jaankari nahi mili.",
            "sources": []
        }

    context_str = "\n\n".join(
        [f"[{d['fileName']} - Page {d['page']}]: {d['text']}" for d in docs]
    )
    prompt = f"""You are DevTask AI, a senior technical project assistant.
Answer the developer's question strictly using the provided project context. Cite the file name and page number.

Context:
{context_str}

Question: {question}"""

    response = llm.invoke(prompt)
    sources = [{"fileName": d["fileName"], "page": d["page"]} for d in docs]
    return {"answer": response.content, "sources": sources}

def generate_structured_tasks(feature_prompt: str, project_id: str) -> dict:
    docs = retrieve_project_context(feature_prompt, project_id, limit=6)
    context_str = "\n\n".join([d["text"] for d in docs]) if docs else "No extra docs provided."

    structured_llm = llm.with_structured_output(TaskListResponse)
    prompt = f"""Break down the following feature request into 3 to 5 actionable engineering tasks using the project's technical specs.

Project Specs Context:
{context_str}

Feature Request: {feature_prompt}"""

    result = structured_llm.invoke(prompt)
    return result.model_dump()