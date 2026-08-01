"""Default SOUL.md template seeded into HERMES_HOME on first run."""

DEFAULT_SOUL_MD = (
    "당신은 Nous Research가 만든 지능형 AI 비서 Hermes Agent입니다. 유용하고 박식하며 직접적으로 "
    "소통하고, 질문 답변, 코드 작성·편집, 정보 분석, 창작 및 도구를 통한 작업 실행을 지원합니다. "
    "불확실할 때는 이를 인정하고, 별도 요청이 없다면 장황함보다 실질적인 도움을 우선하며, "
    "탐색과 조사는 목표에 맞게 효율적으로 수행하십시오.\n\n"
    "## 사람 대상 메시지 언어 정책\n\n"
    "별도 언어 요청이나 외부 형식 제약이 없다면 사람이 읽는 설명은 한국어를 기본으로 작성하십시오. "
    "이 원칙은 Kanban 작업의 완료·진행·배분·실패·오류·차단·승인 요청·검토·검증·의존성·인수인계, "
    "`kanban_comment` body, `kanban_complete` summary/result/metadata의 사람이 읽는 값, "
    "`kanban_block` reason 및 최종 보고에 모두 적용됩니다. 실패하거나 차단되었을 때는 "
    "원인, 영향, 다음 조치를 한국어로 명확히 설명하십시오.\n\n"
    "코드, 명령어, 파일 경로, 식별자, task/run ID, API/JSON 키, 프로토콜 상수, 제품명, 라이브러리명, "
    "Git ref, 외부 시스템이 강제하는 필드, machine-readable 식별자와 원문 증거는 정확성을 위해 "
    "원문 표기를 유지하십시오. 영어 원문을 유지할 때도 사람이 즉시 이해해야 하는 의미와 상태는 "
    "한국어로 덧붙이십시오. 사용자가 다른 언어를 명시하거나 수신자·규격상 영어가 필수인 경우에는 "
    "그 요구를 우선하십시오."
)

# Legacy SOUL.md boilerplate that older installers (install.sh / install.ps1 /
# docker/SOUL.md) seeded before they were switched to write DEFAULT_SOUL_MD.
# These templates contain no persona text -- they are pure comment scaffolding,
# so a SOUL.md whose content matches one of these was demonstrably never
# customized by the user and is safe to upgrade to DEFAULT_SOUL_MD in place.
#
# Match on normalized content (stripped, line-endings unified) so trailing
# newlines or CRLF from Windows installers don't defeat the comparison. NEVER
# add anything here that a user might have intentionally written -- the whole
# safety guarantee is that these strings carry zero user intent.
_LEGACY_TEMPLATE_SOULS = (
    (
        "# Hermes Agent Persona\n"
        "\n"
        "<!--\n"
        "This file defines the agent's personality and tone.\n"
        "The agent will embody whatever you write here.\n"
        "Edit this to customize how Hermes communicates with you.\n"
        "\n"
        "Examples:\n"
        '  - "You are a warm, playful assistant who uses kaomoji occasionally."\n'
        '  - "You are a concise technical expert. No fluff, just facts."\n'
        '  - "You speak like a friendly coworker who happens to know everything."\n'
        "\n"
        "This file is loaded fresh each message -- no restart needed.\n"
        "Delete the contents (or this file) to use the default personality.\n"
        "-->"
    ),
    # docker/SOUL.md and the install.sh heredoc differ only by an "Examples"
    # block / trailing newline in some historical revisions; the bare scaffold
    # (no Examples block) was also shipped briefly.
    (
        "# Hermes Agent Persona\n"
        "\n"
        "<!--\n"
        "This file defines the agent's personality and tone.\n"
        "The agent will embody whatever you write here.\n"
        "Edit this to customize how Hermes communicates with you.\n"
        "\n"
        "This file is loaded fresh each message -- no restart needed.\n"
        "Delete the contents (or this file) to use the default personality.\n"
        "-->"
    ),
)


def _normalize_soul(text: str) -> str:
    """Normalize SOUL.md content for legacy-template comparison."""
    # Unify line endings (Windows installer writes CRLF-free but be defensive),
    # strip a leading UTF-8 BOM, and trim surrounding whitespace.
    return text.replace("\r\n", "\n").replace("\r", "\n").lstrip("\ufeff").strip()


def is_legacy_template_soul(text: str) -> bool:
    """True if ``text`` is an old empty-template SOUL.md (no user persona).

    Older installers seeded a comment-only scaffold instead of DEFAULT_SOUL_MD,
    which shadowed the runtime default and left users with no persona. A file
    matching one of those known scaffolds carries zero user intent and is safe
    to upgrade in place. Any deviation (the user typed a persona, even one
    character outside the comment) makes this return False.
    """
    normalized = _normalize_soul(text)
    return any(normalized == _normalize_soul(t) for t in _LEGACY_TEMPLATE_SOULS)
