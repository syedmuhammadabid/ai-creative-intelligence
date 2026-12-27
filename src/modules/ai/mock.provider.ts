import { guidance, expandPlan, type Plan } from "./budget.policy.js";
import { safeCopy } from "./schemas.js";
import type { Provider, Task } from "./ai.provider.js";
const angles = [
  [
    "Morning ritual",
    "What earns a place in your daily routine?",
    "a sunlit breakfast table",
  ],
  [
    "Detail study",
    "Look closer at the finishing touches.",
    "a studio macro shot",
  ],
  ["In motion", "Where will today take you?", "a busy city crossing"],
  ["Weekend edit", "What makes the weekend yours?", "a quiet outdoor terrace"],
  ["Unboxing", "Start with the reveal.", "an overhead unboxing"],
  ["Day to night", "From first light to last plans.", "a split scene at dusk"],
  ["Travel diary", "What would you pack first?", "an open suitcase"],
  ["Behind the lens", "See it from another angle.", "a rotating studio plinth"],
  [
    "Gift guide",
    "For the person who knows their style.",
    "a ribbon-wrapped box",
  ],
  ["Minimal edit", "Let the essentials stand out.", "a clean neutral backdrop"],
];
export class Mock implements Provider {
  async generate(task: Task) {
    const rows = task.report.creatives;
    if (task.kind === "analysis") {
      const decisions: Plan["decisions"] = rows.map((row) => ({
        creativeId: row.creativeId,
        experiment: {
          winning:
            "Compare a new opening with the current hook in a matched audience. Monitor CPA and ROAS for signs of fatigue.",
          scaling_opportunity:
            "Keep the original creative as a control and test a broader audience. Watch whether ROAS holds as reach grows.",
          underperforming:
            "Test an earlier product reveal against the current opening with the same audience. Compare purchases per click.",
          average:
            "Hold targeting constant and test a clearer offer. Compare acquisition cost alongside ROAS to check the tradeoff.",
          insufficient_data:
            "Keep delivery conditions stable and collect more observations before drawing a conclusion. Monitor purchases and reach.",
        }[row.classification],
        optionId: guidance(row).options[0].id,
        priority:
          row.classification === "underperforming" ||
          row.classification === "scaling_opportunity"
            ? "high"
            : row.classification === "winning"
              ? "medium"
              : "low",
        confidence:
          row.classification === "insufficient_data" ||
          row.classification === "average"
            ? "low"
            : "medium",
      }));
      return expandPlan(rows, {
        decisions,
        summary: [...new Set(rows.map((r) => r.classification))]
          .map(
            (key) =>
              ({
                winning: "Winning creatives meet both targets at higher spend.",
                scaling_opportunity:
                  "Test a gradual increase where both targets hold at lower spend.",
                underperforming:
                  "Review creatives missing both targets before committing more budget.",
                insufficient_data:
                  "Defer decisions on creatives below the evidence threshold.",
                average:
                  "Mixed results call for a controlled test before shifting spend.",
              })[key],
          )
          .join(" "),
        risks: [
          "Changes are hypotheses. Monitor cost and return as delivery changes. Revenue does not measure profit.",
        ],
      });
    }
    const { platform, conceptCount } = task.input;
    const safe = (value: string, fallback: string) =>
      safeCopy(value) ? value : fallback;
    const product = safe(task.input.product, "the product"),
      targetAudience = safe(task.input.targetAudience, "the intended audience"),
      brandTone = safe(task.input.brandTone, "Brand-led"),
      objective = safe(task.input.objective, "test audience interest");
    const lead =
      rows.find((r) =>
        ["winning", "scaling_opportunity"].includes(r.classification),
      ) ?? rows[0];
    const weak = rows.find((r) => r.classification === "underperforming");
    return {
      concepts: Array.from({ length: conceptCount }, (_, i) => {
        const [angle, hook, scene] = angles[i % angles.length];
        const alternate = i >= angles.length;
        const title = alternate ? angle + " in silhouette" : angle;
        return {
          title,
          format:
            platform === "tiktok"
              ? "video"
              : platform === "google"
                ? "image"
                : i % 2
                  ? "carousel"
                  : lead.creativeType,
          marketingAngle: title + " for " + targetAudience,
          openingHook: alternate ? "Picture this. " + hook : hook,
          headline: title + " | " + product,
          primaryCopy:
            hook +
            " Discover " +
            product +
            " in " +
            scene +
            ". Explore the details and choose your favorite.",
          callToAction: "Shop now",
          visualDirection:
            brandTone +
            " styling for " +
            platform +
            ". Open on " +
            scene +
            " and finish on the product.",
          imageGenerationPrompt:
            "Commercial photograph of " +
            product +
            " in " +
            scene +
            ", " +
            (alternate ? "dramatic backlight" : "soft side lighting") +
            ", crisp foreground texture, negative space above, " +
            brandTone +
            " palette.",
          supportingCreativeIds: [
            ...new Set([lead.creativeId, ...(weak ? [weak.creativeId] : [])]),
          ],
          rationale:
            "Test " +
            angle +
            " against the historical " +
            lead.creativeType +
            " baseline (" +
            lead.classification.replaceAll("_", " ") +
            "). " +
            (weak
              ? "Contrast a clear product reveal with the weaker example. "
              : "") +
            "Goal is to " +
            objective,
        };
      }),
    };
  }
}
