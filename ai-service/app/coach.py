from .models import CoachRequest
from .prompts.build import coach_context
from .providers import Message


def coach_messages(req: CoachRequest) -> list[Message]:
    turns = [Message(t.role, t.content) for t in req.history[-8:]]
    while turns and turns[0].role != "user":
        turns.pop(0)
    turns.append(Message("user", coach_context(req) + req.question.strip()))
    return turns
