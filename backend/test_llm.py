# pip install langchain-openai
import os
from langchain_openai import ChatOpenAI
from langchain_core.tools import tool

from dotenv import load_dotenv
load_dotenv()

@tool
def add(a: int, b: int) -> int:
    """Add two numbers."""
    return a + b

llm = ChatOpenAI(
    base_url="https://api.xkiro.com/v1",
    api_key=os.environ["LLM_API_KEY"],
    model=os.environ["LLM_MODEL"],
    max_retries=3,
)
print(llm.invoke("Say hi").content)
print(llm.bind_tools([add]).invoke("Use the tool: 21 + 21").tool_calls)