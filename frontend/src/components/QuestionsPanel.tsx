import React, { useMemo, useState } from "react";
import {
  Check,
  Copy,
  Download,
  Edit3,
  HelpCircle,
  Plus,
  Trash2,
} from "lucide-react";
import type { ClarificationQuestion, PriorityLevel } from "../types/briefready";

interface QuestionsPanelProps {
  questions: ClarificationQuestion[];
  highlightedQuestionId?: string | null;
  onUpdateQuestions: (updated: ClarificationQuestion[]) => void;
}

export const QuestionsPanel: React.FC<QuestionsPanelProps> = ({
  questions,
  highlightedQuestionId,
  onUpdateQuestions,
}) => {
  const [priorityFilter, setPriorityFilter] = useState<"ALL" | PriorityLevel>("ALL");
  const [sortBy, setSortBy] = useState<"priority" | "impact" | "category">("priority");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [newQuestionText, setNewQuestionText] = useState("");
  const [newQuestionPriority, setNewQuestionPriority] = useState<PriorityLevel>("IMPORTANT");
  const [copied, setCopied] = useState(false);

  const visibleQuestions = useMemo(() => {
    const filtered =
      priorityFilter === "ALL"
        ? [...questions]
        : questions.filter((q) => q.priority === priorityFilter);

    const pOrder: Record<PriorityLevel, number> = {
      CRITICAL: 0,
      IMPORTANT: 1,
      OPTIONAL: 2,
    };
    if (sortBy === "priority") {
      filtered.sort(
        (a, b) =>
          pOrder[a.priority] - pOrder[b.priority] ||
          (b.impact_score?.total_score ?? 0) - (a.impact_score?.total_score ?? 0)
      );
    } else if (sortBy === "impact") {
      filtered.sort(
        (a, b) =>
          (b.impact_score?.total_score ?? 0) - (a.impact_score?.total_score ?? 0)
      );
    } else {
      filtered.sort((a, b) => a.category.localeCompare(b.category));
    }
    return filtered;
  }, [questions, priorityFilter, sortBy]);

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newQuestionText.trim()) return;
    const baseScore =
      newQuestionPriority === "CRITICAL" ? 8 : newQuestionPriority === "IMPORTANT" ? 6 : 3;
    const nextItem: ClarificationQuestion = {
      id: `Q-${questions.length + 1 < 10 ? "0" : ""}${questions.length + 1}`,
      question: newQuestionText.trim(),
      priority: newQuestionPriority,
      priority_reason: "Custom clarification question added by human reviewer.",
      impact_score: {
        scope_impact: baseScore,
        design_impact: baseScore,
        development_impact: baseScore,
        delivery_impact: baseScore,
        total_score: baseScore * 4,
      },
      impact_areas: ["Human Review"],
      category: "Custom Question",
      is_custom: true,
      is_answered: false,
    };
    onUpdateQuestions([...questions, nextItem]);
    setNewQuestionText("");
  };

  const handleSaveEdit = (id: string) => {
    if (!editDraft.trim()) return;
    onUpdateQuestions(
      questions.map((q) => (q.id === id ? { ...q, question: editDraft.trim() } : q))
    );
    setEditingId(null);
  };

  const handleDelete = (id: string) => {
    onUpdateQuestions(questions.filter((q) => q.id !== id));
  };

  const handleToggleAnswered = (id: string) => {
    onUpdateQuestions(
      questions.map((q) => (q.id === id ? { ...q, is_answered: !q.is_answered } : q))
    );
  };

  const formatForClient = () => {
    const groups: PriorityLevel[] = ["CRITICAL", "IMPORTANT", "OPTIONAL"];
    const lines: string[] = [
      "Hi,",
      "Before we finalize scope and begin development, could you please clarify the following points?",
      "",
    ];
    for (const grp of groups) {
      const grpItems = questions.filter((q) => q.priority === grp);
      if (grpItems.length === 0) continue;
      lines.push(`=== ${grp} QUESTIONS ===`);
      grpItems.forEach((q, idx) => {
        lines.push(`${idx + 1}. ${q.question}`);
      });
      lines.push("");
    }
    return lines.join("\n");
  };

  const handleCopyAll = async () => {
    await navigator.clipboard.writeText(formatForClient());
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleExportTxt = () => {
    const blob = new Blob([formatForClient()], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "briefready-client-questions.txt";
    a.click();
    URL.revokeObjectURL(url);
  };

  const priorityBadge = (p: PriorityLevel) => {
    if (p === "CRITICAL") {
      return "bg-[#FFF1F2] text-[#BE123C] border-[#FECDD3]";
    }
    if (p === "IMPORTANT") {
      return "bg-[#FEF3C7] text-[#B45309] border-[#F59E0B]/40";
    }
    return "bg-[#EEF4F1] text-[#00796B] border-[#B2DFDB]";
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="rounded-lg bg-[#FFFFFF] border border-[#DCE7E1] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(["ALL", "CRITICAL", "IMPORTANT", "OPTIONAL"] as const).map((level) => (
            <button
              key={level}
              type="button"
              onClick={() => setPriorityFilter(level)}
              className={`px-3 py-1.5 rounded-md text-xs font-mono border transition-colors ${
                priorityFilter === level
                  ? "bg-[#00796B] text-white border-[#00796B]"
                  : "bg-[#FFFFFF] text-[#64756E] border-[#DCE7E1] hover:text-[#172923] hover:bg-[#EEF4F1]"
              }`}
            >
              {level} (
              {level === "ALL"
                ? questions.length
                : questions.filter((q) => q.priority === level).length}
              )
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={sortBy}
            onChange={(e) =>
              setSortBy(e.target.value as "priority" | "impact" | "category")
            }
            className="rounded-md bg-[#FFFFFF] border border-[#DCE7E1] px-2.5 py-1.5 text-xs text-[#172923] focus:outline-none focus:border-[#00796B]"
          >
            <option value="priority">Sort by Priority Tier</option>
            <option value="impact">Sort by Impact Score</option>
            <option value="category">Sort by Category</option>
          </select>

          <button
            type="button"
            onClick={handleCopyAll}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-[#FFFFFF] hover:bg-[#EEF4F1] text-[#00796B] border border-[#00796B]"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-[#00796B]" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            {copied ? "Copied!" : "Copy All"}
          </button>

          <button
            type="button"
            onClick={handleExportTxt}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-[#00796B] hover:bg-[#004E40] text-white"
          >
            <Download className="w-3.5 h-3.5" />
            Export Questions
          </button>
        </div>
      </div>

      {/* Add Custom Question */}
      <form
        onSubmit={handleAddCustom}
        className="rounded-lg bg-[#FFFFFF] border border-[#DCE7E1] p-4 flex flex-wrap gap-3 items-center"
      >
        <input
          type="text"
          value={newQuestionText}
          onChange={(e) => setNewQuestionText(e.target.value)}
          placeholder="Add a custom client clarification question..."
          className="flex-1 min-w-[240px] rounded-md bg-[#FFFFFF] border border-[#DCE7E1] px-3 py-2 text-xs text-[#172923] placeholder-[#64756E]/70 focus:outline-none focus:border-[#00796B]"
        />
        <select
          value={newQuestionPriority}
          onChange={(e) => setNewQuestionPriority(e.target.value as PriorityLevel)}
          className="rounded-md bg-[#FFFFFF] border border-[#DCE7E1] px-3 py-2 text-xs text-[#172923] focus:outline-none focus:border-[#00796B]"
        >
          <option value="CRITICAL">CRITICAL</option>
          <option value="IMPORTANT">IMPORTANT</option>
          <option value="OPTIONAL">OPTIONAL</option>
        </select>
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-xs font-medium bg-[#00796B] hover:bg-[#004E40] text-white"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Question
        </button>
      </form>

      {/* Questions List */}
      <div className="space-y-3">
        {visibleQuestions.length === 0 ? (
          <div className="rounded-lg bg-[#FFFFFF] border border-[#DCE7E1] p-6 text-center text-xs text-[#64756E]">
            No questions match the selected filter.
          </div>
        ) : (
          visibleQuestions.map((q) => {
            const isHighlighted = highlightedQuestionId === q.id;
            const isEditing = editingId === q.id;

            return (
              <div
                key={q.id}
                className={`rounded-lg p-4 border transition-colors ${
                  isHighlighted
                    ? "bg-[#FFFFFF] border-[#00796B] ring-1 ring-[#00796B]/30"
                    : q.is_answered
                    ? "bg-[#F7FAF9] border-[#B2DFDB]"
                    : "bg-[#FFFFFF] border-[#DCE7E1]"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-mono font-semibold text-[#004E40]">
                      {q.id}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-mono font-semibold border ${priorityBadge(
                        q.priority
                      )}`}
                    >
                      {q.priority}
                    </span>
                    {q.impact_score && (
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#EEF4F1] text-[#004E40] border border-[#DCE7E1]">
                        Impact: {q.impact_score.total_score}/40
                      </span>
                    )}
                    <span className="text-[11px] text-[#64756E] bg-[#F7FAF9] border border-[#DCE7E1] px-2 py-0.5 rounded">
                      {q.category}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleToggleAnswered(q.id)}
                      className={`px-2.5 py-1 rounded text-[11px] font-mono border transition-colors ${
                        q.is_answered
                          ? "bg-[#E6F4F1] text-[#00796B] border-[#B2DFDB]"
                          : "bg-[#FFFFFF] text-[#64756E] border-[#DCE7E1] hover:text-[#172923]"
                      }`}
                    >
                      {q.is_answered ? "Answered" : "Mark Answered"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(q.id);
                        setEditDraft(q.question);
                      }}
                      title="Edit question"
                      className="p-1.5 rounded bg-[#FFFFFF] border border-[#DCE7E1] text-[#64756E] hover:text-[#00796B]"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(q.id)}
                      title="Delete question"
                      className="p-1.5 rounded bg-[#FFFFFF] border border-[#DCE7E1] text-[#64756E] hover:text-[#BE123C]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {isEditing ? (
                  <div className="flex gap-2 my-2">
                    <input
                      type="text"
                      value={editDraft}
                      onChange={(e) => setEditDraft(e.target.value)}
                      className="flex-1 rounded-md bg-[#FFFFFF] border border-[#00796B] px-3 py-1.5 text-sm text-[#172923] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleSaveEdit(q.id)}
                      className="px-3 py-1.5 rounded-md text-xs font-medium bg-[#00796B] text-white"
                    >
                      Save
                    </button>
                  </div>
                ) : (
                  <p className="text-sm font-medium text-[#172923] flex items-start gap-2">
                    <HelpCircle className="w-4 h-4 text-[#00796B] shrink-0 mt-0.5" />
                    <span>{q.question}</span>
                  </p>
                )}

                <div className="mt-2.5 text-xs text-[#64756E] bg-[#F7FAF9] border border-[#DCE7E1] rounded-md p-2.5 space-y-2">
                  <div>
                    <strong className="text-[#172923]">Explainable Reasoning:</strong>{" "}
                    {q.priority_reason}
                  </div>
                  {q.impact_score && (
                    <div className="grid grid-cols-4 gap-2 text-[11px] font-mono pt-1">
                      <div className="bg-[#FFFFFF] border border-[#DCE7E1] rounded px-2 py-1">
                        Scope: {q.impact_score.scope_impact}/10
                      </div>
                      <div className="bg-[#FFFFFF] border border-[#DCE7E1] rounded px-2 py-1">
                        Design: {q.impact_score.design_impact}/10
                      </div>
                      <div className="bg-[#FFFFFF] border border-[#DCE7E1] rounded px-2 py-1">
                        Dev: {q.impact_score.development_impact}/10
                      </div>
                      <div className="bg-[#FFFFFF] border border-[#DCE7E1] rounded px-2 py-1">
                        Delivery: {q.impact_score.delivery_impact}/10
                      </div>
                    </div>
                  )}
                  {q.impact_areas.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {q.impact_areas.map((area, idx) => (
                        <span
                          key={idx}
                          className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#EEF4F1] text-[#004E40] border border-[#B2DFDB]"
                        >
                          {area}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
