"""Everything you are likely to want to change lives in this file."""

# The Claude model that picks and summarizes stories.
# "claude-haiku-5-5" is the low-cost choice; "claude-opus-5-6" is stronger but costs more.
MODEL = "claude-haiku-5-5"

# Most scans that may use Claude in one day (UTC), however they are started. Two are scheduled.
MAX_SCANS_PER_DAY = 4

# How many days back a story may have been published and still count as news.
MAX_AGE_DAYS = 7

# Most new stories sent to Claude in one run (keeps the cost predictable).
MAX_CANDIDATES = 160
# Most from any single source, so one busy source cannot crowd out the rest.
MAX_PER_SOURCE = 40
# Stories sent to Claude per request.
BATCH_SIZE = 40

# Paid web searches per run ($10 per 1,000). Set to 0 to switch web search off.
WEB_SEARCHES = 5

# Sites with a feed. "filter": True means the source covers many subjects, so an
# item must mention both an AI word and a science word before Claude sees it.
FEEDS = [
    {"name": "Google DeepMind", "url": "https://deepmind.google/blog/rss.xml"},
    {"name": "Google Research", "url": "https://research.google/blog/rss/"},
    {"name": "Microsoft Research", "url": "https://www.microsoft.com/en-us/research/feed/"},
    {"name": "OpenAI", "url": "https://openai.com/news/rss.xml"},
    {"name": "Hugging Face", "url": "https://huggingface.co/blog/feed.xml"},
    {"name": "MIT News", "url": "https://news.mit.edu/rss/topic/artificial-intelligence2"},
    {"name": "MIT News", "url": "https://news.mit.edu/rss/topic/materials-science-and-engineering"},
    {"name": "Phys.org", "url": "https://phys.org/rss-feed/chemistry-news/materials-science/"},
    {
        "name": "arXiv",
        "url": "https://rss.arxiv.org/rss/cond-mat.mtrl-sci+physics.chem-ph+cs.LG+cs.AI",
        "filter": True,
    },
]

# Journals, looked up by ISSN in the free Crossref database.
JOURNALS = [
    {"name": "npj Computational Materials", "issn": "2057-3960"},
    {"name": "Nature Machine Intelligence", "issn": "2522-5839"},
    {"name": "Nature Materials", "issn": "1476-4660", "filter": True},
    {"name": "Nature Computational Science", "issn": "2662-8457", "filter": True},
    {"name": "Digital Discovery", "issn": "2635-098X"},
]

AI_WORDS = [
    "machine learning", "machine-learning", "machine-learned", "deep learning", "deep-learning",
    "symbolic regression", "neural", "foundation model", "language model",
    "llm", "generative", "diffusion model", "transformer", "artificial intelligence",
    "ai", "active learning", "autonomous", "self-driving lab", "interatomic potential",
    "force field", "agent", "agents", "agentic", "pretrained", "pre-trained",
]
SCIENCE_WORDS = [
    "material", "materials", "crystal", "crystals", "crystalline", "molecule", "molecules",
    "molecular", "chemistry", "chemical", "catalyst", "catalysts", "battery", "batteries",
    "alloy", "alloys", "polymer", "polymers", "protein", "proteins", "atomistic",
    "interatomic", "density functional", "superconductor", "superconductors",
    "semiconductor", "semiconductors", "scientific discovery", "scientific foundation",
    "ai for science", "ai scientist", "autonomous research", "weather", "genomic",
]
