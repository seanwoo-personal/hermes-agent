"""Language-policy coverage for the default profile template."""

from hermes_cli.default_soul import DEFAULT_SOUL_MD


def test_default_soul_uses_korean_for_human_facing_status_messages():
    assert "한국어를 기본" in DEFAULT_SOUL_MD
    for marker in (
        "완료·진행·배분·실패·오류·차단·승인 요청·검토·검증·의존성·인수인계",
        "`kanban_comment` body",
        "`kanban_complete` summary/result/metadata",
        "`kanban_block` reason",
        "최종 보고",
    ):
        assert marker in DEFAULT_SOUL_MD
    assert "코드, 명령어, 파일 경로, 식별자" in DEFAULT_SOUL_MD
    assert "machine-readable 식별자와 원문 증거" in DEFAULT_SOUL_MD
    assert "원문 표기" in DEFAULT_SOUL_MD