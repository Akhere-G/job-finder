type SkillEntry = {
  name: string;
  aliases: readonly string[];
  exactCase: readonly string[];
};

function skill(
  name: string,
  aliases: readonly string[] = [],
  exactCase: readonly string[] = [],
): SkillEntry {
  return { name, aliases, exactCase };
}

function exact(name: string, aliases: readonly string[] = []): SkillEntry {
  return { name, aliases, exactCase: [name] };
}

const LANGUAGES: readonly SkillEntry[] = [
  skill("JavaScript", ["ECMAScript", "ES6"], ["JS"]),
  skill("TypeScript", [], ["TS"]),
  skill("Python", ["Python3"]),
  skill("Java"),
  skill("Kotlin"),
  skill("Scala"),
  exact("Go", ["Golang"]),
  skill("Rust"),
  exact("C"),
  skill("C++", ["Cpp"]),
  skill("C#", ["CSharp", "C Sharp"]),
  skill("Ruby"),
  skill("PHP"),
  exact("Swift"),
  skill("Objective-C", ["ObjC"]),
  exact("Dart"),
  skill("Elixir"),
  skill("Erlang"),
  skill("Haskell"),
  skill("Clojure"),
  skill("F#", ["FSharp"]),
  skill("OCaml"),
  exact("R"),
  exact("Julia"),
  skill("MATLAB"),
  exact("Perl"),
  skill("Lua"),
  skill("Groovy"),
  skill("Solidity"),
  skill("COBOL"),
  skill("Fortran"),
  exact("Elm"),
  skill("Zig"),
  skill("Bash", ["Shell scripting"]),
  skill("PowerShell"),
  skill("SQL"),
  skill("PL/SQL"),
  skill("T-SQL"),
  skill("HTML", ["HTML5"]),
  skill("CSS", ["CSS3"]),
  skill("Sass", ["SCSS"]),
  skill("WebAssembly", ["Wasm"]),
  exact("VBA"),
  exact("SAS"),
  skill("SPSS"),
  skill("Stata"),
  skill("Verilog"),
  skill("VHDL"),
  skill("GraphQL"),
];

const FRONTEND: readonly SkillEntry[] = [
  skill("React", ["React.js", "ReactJS"], ["React"]),
  skill("Next.js", ["NextJS"]),
  skill("Vue.js", ["Vue", "VueJS", "Vue 3"]),
  skill("Nuxt", ["Nuxt.js"]),
  skill("Angular", ["AngularJS"]),
  skill("Svelte"),
  skill("SvelteKit"),
  exact("Remix"),
  skill("Gatsby"),
  skill("Ember.js", ["EmberJS"]),
  skill("jQuery"),
  skill("Redux"),
  skill("MobX"),
  skill("Zustand"),
  skill("React Query", ["TanStack Query"]),
  skill("Tailwind CSS", ["Tailwind", "TailwindCSS"]),
  exact("Bootstrap"),
  skill("Material UI", [], ["MUI"]),
  skill("Styled Components", ["styled-components"]),
  skill("Webpack"),
  exact("Vite"),
  skill("Babel"),
  skill("esbuild"),
  skill("Storybook"),
  skill("Three.js", ["ThreeJS"]),
  skill("D3.js", ["D3js"], ["D3"]),
  skill("WebGL"),
  skill("WebSockets", ["WebSocket"]),
  skill("WebRTC"),
  skill("Web Components"),
  skill("Progressive Web Apps", [], ["PWA"]),
  skill("Accessibility", ["a11y"]),
  skill("WCAG"),
  exact("SEO"),
  skill("Responsive design"),
];

const MOBILE: readonly SkillEntry[] = [
  exact("iOS"),
  skill("Android"),
  skill("SwiftUI"),
  skill("UIKit"),
  skill("Jetpack Compose"),
  skill("React Native"),
  skill("Flutter"),
  skill("Xamarin"),
  skill("Ionic"),
  skill("Kotlin Multiplatform", ["KMP"]),
  skill("Xcode"),
  skill("Android Studio"),
  skill("Core Data"),
  skill("RxJava"),
  skill("RxSwift"),
  skill("Combine framework"),
];

const BACKEND: readonly SkillEntry[] = [
  skill("Node.js", ["NodeJS"], ["Node"]),
  skill("Deno"),
  exact("Bun"),
  skill("Express.js", ["ExpressJS"]),
  skill("NestJS", ["Nest.js"]),
  skill("Fastify"),
  skill("Koa"),
  skill("Django"),
  skill("Flask"),
  skill("FastAPI"),
  skill("Celery"),
  skill("SQLAlchemy"),
  skill("Ruby on Rails", ["RoR"], ["Rails"]),
  skill("Sidekiq"),
  skill("Laravel"),
  skill("Symfony"),
  skill("Spring Boot", ["SpringBoot"]),
  exact("Spring", ["Spring Framework"]),
  skill("Hibernate"),
  skill("Quarkus"),
  skill("Micronaut"),
  skill("Ktor"),
  skill("Vert.x"),
  skill(".NET", ["dotnet", ".NET Core"]),
  skill("ASP.NET", ["ASP.NET Core"]),
  skill("Entity Framework"),
  exact("Gin"),
  skill("Actix"),
  skill("Tokio"),
  exact("Phoenix"),
  skill("Akka"),
  skill("gRPC"),
  skill("Protocol Buffers", ["Protobuf"]),
  skill("REST APIs", ["RESTful", "REST API"], ["REST"]),
  skill("OpenAPI", ["Swagger"]),
  skill("tRPC"),
  skill("Prisma"),
  skill("TypeORM"),
  skill("Sequelize"),
  skill("Microservices", ["Microservice", "Micro-services"]),
  skill("Distributed Systems", ["Distributed System"]),
  skill("Event-driven architecture", ["Event-driven", "Event driven"]),
  skill("Domain-driven design", [], ["DDD"]),
  skill("Event sourcing"),
  skill("CQRS"),
  skill("Serverless"),
  skill("System design"),
  skill("API design"),
  skill("Concurrency"),
  skill("Multithreading"),
];

const DATA_STORES: readonly SkillEntry[] = [
  skill("PostgreSQL", ["Postgres", "Postgre", "psql"]),
  skill("MySQL"),
  skill("MariaDB"),
  skill("SQLite"),
  skill("SQL Server", ["MSSQL", "Microsoft SQL Server"]),
  exact("Oracle", ["Oracle Database"]),
  skill("MongoDB", ["Mongo"]),
  skill("Cassandra"),
  skill("ScyllaDB"),
  skill("Redis"),
  skill("Memcached"),
  skill("DynamoDB"),
  skill("Cosmos DB", ["CosmosDB"]),
  skill("Couchbase"),
  skill("CouchDB"),
  skill("Neo4j"),
  skill("Elasticsearch", ["Elastic Search"]),
  skill("OpenSearch"),
  skill("Solr"),
  skill("ClickHouse"),
  skill("TimescaleDB"),
  skill("InfluxDB"),
  skill("CockroachDB"),
  skill("Firestore"),
  skill("Supabase"),
  skill("pgvector"),
  skill("Pinecone"),
  skill("Weaviate"),
  skill("Vector databases", ["Vector database"]),
  skill("NoSQL"),
  skill("Snowflake"),
  skill("BigQuery"),
  skill("Redshift"),
  skill("Databricks"),
  skill("Delta Lake"),
  skill("Apache Iceberg"),
];

const DATA_ENGINEERING: readonly SkillEntry[] = [
  skill("Kafka", ["Apache Kafka"]),
  skill("RabbitMQ"),
  skill("ActiveMQ"),
  skill("Amazon Kinesis", ["Kinesis"]),
  exact("Pub/Sub", ["Google Pub/Sub"]),
  skill("NATS"),
  skill("Apache Pulsar"),
  skill("Apache Spark", ["PySpark"], ["Spark"]),
  skill("Apache Flink", ["Flink"]),
  skill("Hadoop"),
  exact("Hive"),
  skill("Presto"),
  skill("Trino"),
  skill("Airflow", ["Apache Airflow"]),
  skill("Dagster"),
  skill("Prefect"),
  skill("Luigi"),
  exact("dbt", ["Data Build Tool"]),
  skill("Fivetran"),
  skill("Airbyte"),
  skill("ETL"),
  skill("ELT"),
  skill("Data pipelines", ["Data pipeline"]),
  skill("Data warehousing", ["Data warehouse"]),
  skill("Data modelling", ["Data modeling"]),
  skill("Data lakes", ["Data lake"]),
  skill("Stream processing"),
  skill("Looker"),
  skill("Tableau"),
  skill("Power BI", ["PowerBI"]),
  skill("Metabase"),
  skill("Superset", ["Apache Superset"]),
  exact("Excel", ["Microsoft Excel"]),
  skill("Google Analytics"),
  skill("Mixpanel"),
  exact("Amplitude"),
  skill("A/B testing", ["AB testing", "Experimentation"]),
  skill("Statistics", ["Statistical analysis"]),
];

const MACHINE_LEARNING: readonly SkillEntry[] = [
  skill("Machine Learning", [], ["ML"]),
  skill("Deep Learning"),
  skill("Large Language Models", ["LLMs", "LLM"]),
  skill("Generative AI", ["GenAI", "Gen AI"]),
  skill("Natural Language Processing", [], ["NLP"]),
  skill("Computer Vision"),
  skill("Reinforcement Learning"),
  skill(
    "Retrieval-augmented generation",
    ["Retrieval augmented generation"],
    ["RAG"],
  ),
  skill("Prompt engineering"),
  skill("MLOps"),
  skill("TensorFlow"),
  skill("PyTorch"),
  skill("JAX"),
  skill("Keras"),
  skill("scikit-learn", ["sklearn", "scikit learn"]),
  skill("pandas"),
  skill("NumPy"),
  skill("SciPy"),
  skill("Polars"),
  skill("Jupyter", ["Jupyter Notebooks"]),
  skill("Hugging Face", ["HuggingFace"]),
  skill("LangChain"),
  skill("LlamaIndex"),
  skill("MLflow"),
  skill("Kubeflow"),
  skill("SageMaker", ["Amazon SageMaker"]),
  skill("Vertex AI"),
  skill("Amazon Bedrock"),
  skill("XGBoost"),
  skill("LightGBM"),
  skill("OpenCV"),
  skill("CUDA"),
  skill("Embeddings"),
];

const CLOUD_AND_INFRASTRUCTURE: readonly SkillEntry[] = [
  skill("AWS", ["Amazon Web Services"]),
  skill("GCP", ["Google Cloud", "Google Cloud Platform"]),
  skill("Azure", ["Microsoft Azure"]),
  skill("AWS Lambda"),
  exact("S3", ["Amazon S3"]),
  exact("EC2"),
  exact("ECS"),
  exact("EKS"),
  exact("RDS"),
  exact("Aurora", ["Amazon Aurora"]),
  exact("SQS", ["Amazon SQS"]),
  exact("SNS"),
  skill("CloudFormation"),
  skill("CloudWatch"),
  skill("Step Functions"),
  skill("API Gateway"),
  skill("Cloud Run"),
  skill("GKE"),
  skill("AKS"),
  skill("Cloud Functions"),
  skill("Firebase"),
  skill("Heroku"),
  skill("Vercel"),
  skill("Netlify"),
  skill("Cloudflare"),
  skill("DigitalOcean"),
  skill("Docker"),
  skill("Kubernetes", ["k8s"]),
  exact("Helm"),
  skill("OpenShift"),
  skill("Istio"),
  skill("Linkerd"),
  exact("Envoy", ["Envoy Proxy"]),
  skill("Nginx"),
  skill("HAProxy"),
  skill("Terraform"),
  skill("OpenTofu"),
  skill("Pulumi"),
  skill("AWS CDK", ["CDK"]),
  skill("Ansible"),
  exact("Puppet"),
  exact("Chef"),
  skill("Packer"),
  exact("Vault", ["HashiCorp Vault"]),
  exact("Consul"),
  exact("Nomad"),
  skill("Infrastructure as Code", [], ["IaC"]),
  skill("Linux"),
  skill("Unix"),
  skill("Windows Server"),
  skill("Active Directory"),
  skill("Networking"),
  skill("TCP/IP"),
  exact("DNS"),
  exact("CDN"),
  skill("Load balancing"),
  skill("Virtualisation", ["Virtualization", "VMware"]),
];

const DEVOPS_AND_OBSERVABILITY: readonly SkillEntry[] = [
  skill("CI/CD", [
    "CI / CD",
    "Continuous integration",
    "Continuous delivery",
    "Continuous deployment",
  ]),
  skill("DevOps"),
  skill("SRE", ["Site Reliability Engineering", "Site reliability"]),
  skill("GitHub Actions"),
  skill("GitLab CI", ["GitLab"]),
  skill("Jenkins"),
  skill("CircleCI"),
  skill("Buildkite"),
  skill("Argo CD", ["ArgoCD"]),
  skill("Flux CD", ["FluxCD"]),
  skill("Spinnaker"),
  skill("Git"),
  skill("GitHub"),
  skill("Bitbucket"),
  skill("Bazel"),
  skill("Gradle"),
  skill("Maven"),
  skill("npm"),
  skill("Prometheus"),
  skill("Grafana"),
  skill("Datadog"),
  skill("Splunk"),
  skill("New Relic"),
  skill("Sentry"),
  skill("Honeycomb"),
  skill("OpenTelemetry", [], ["OTel"]),
  skill("Jaeger"),
  skill("ELK stack", ["ELK"]),
  skill("Kibana"),
  skill("Logstash"),
  skill("PagerDuty"),
  skill("Observability"),
  skill("Incident management", ["Incident response"]),
  skill("Chaos engineering"),
  skill("Performance tuning", [
    "Performance optimisation",
    "Performance optimization",
  ]),
];

const TESTING: readonly SkillEntry[] = [
  skill("TDD", ["Test-driven development", "Test driven development"]),
  skill("BDD", ["Behaviour-driven development", "Behavior-driven development"]),
  skill("Unit testing"),
  skill("Integration testing"),
  skill("Test automation", ["Automated testing"]),
  skill("Jest"),
  skill("Vitest"),
  skill("Mocha"),
  skill("Jasmine"),
  skill("Cypress"),
  skill("Playwright"),
  skill("Selenium"),
  skill("Puppeteer"),
  skill("Testing Library", ["React Testing Library"]),
  skill("JUnit"),
  skill("TestNG"),
  skill("Mockito"),
  skill("pytest"),
  skill("RSpec"),
  skill("Cucumber"),
  skill("Gherkin"),
  skill("Appium"),
  skill("Espresso"),
  skill("XCTest"),
  skill("Postman"),
  skill("JMeter"),
  exact("k6"),
  skill("Gatling"),
  skill("Load testing", ["Performance testing"]),
  skill("Contract testing"),
];

const SECURITY: readonly SkillEntry[] = [
  skill("OAuth", ["OAuth2", "OAuth 2.0"]),
  skill("OpenID Connect", [], ["OIDC"]),
  skill("SAML"),
  skill("JWT"),
  exact("IAM", ["Identity and access management"]),
  skill("OWASP"),
  skill("Penetration testing", ["Pen testing", "Pentesting"]),
  skill("Threat modelling", ["Threat modeling"]),
  skill("SIEM"),
  skill("SOC 2", ["SOC2"]),
  skill("ISO 27001"),
  skill("PCI DSS", ["PCI-DSS"]),
  skill("GDPR"),
  skill("Cryptography", ["Encryption"]),
  skill("Application security", ["AppSec"]),
  skill("Cloud security"),
  skill("Network security"),
  skill("Vulnerability management"),
  skill("Zero trust"),
  skill("Burp Suite"),
  skill("Wireshark"),
  skill("Snyk"),
  skill("Okta"),
];

const EMBEDDED_AND_OTHER: readonly SkillEntry[] = [
  skill("Embedded systems", ["Embedded software"]),
  skill("RTOS", ["FreeRTOS"]),
  skill("FPGA"),
  exact("ARM", ["ARM Cortex"]),
  skill("Embedded Linux"),
  skill("Yocto"),
  skill("ROS", ["Robot Operating System"]),
  skill("IoT", ["Internet of Things"]),
  skill("MQTT"),
  skill("Bluetooth Low Energy", ["BLE"]),
  skill("CAN bus"),
  skill("Robotics"),
  skill("Blockchain"),
  skill("Ethereum"),
  skill("Web3"),
  skill("Smart contracts"),
  exact("Unity", ["Unity3D"]),
  skill("Unreal Engine", ["Unreal"]),
  skill("Game development"),
  skill("OpenGL"),
  skill("Vulkan"),
  skill("Salesforce"),
  exact("SAP"),
  skill("ServiceNow"),
  skill("Dynamics 365"),
  skill("Shopify"),
  skill("WordPress"),
  skill("Contentful"),
  skill("Stripe API"),
];

const DESIGN_AND_PRODUCT: readonly SkillEntry[] = [
  skill("Figma"),
  exact("Sketch"),
  skill("Adobe XD"),
  skill("Photoshop", ["Adobe Photoshop"]),
  exact("Illustrator", ["Adobe Illustrator"]),
  skill("InVision"),
  skill("Framer"),
  skill("Design systems", ["Design system"]),
  skill("Prototyping"),
  skill("Wireframing", ["Wireframes"]),
  skill("User research", ["UX research"]),
  skill("Usability testing"),
  skill("Interaction design"),
  skill("UI design"),
  skill("UX design"),
  skill("Product discovery"),
  skill("Agile"),
  skill("Scrum"),
  skill("Kanban"),
  exact("Lean"),
  skill("Jira"),
  skill("Confluence"),
  skill("Linear app"),
  exact("Notion"),
  skill("Miro"),
  skill("Code review", ["Code reviews"]),
  skill("Pair programming"),
  skill("Technical writing"),
  skill("Mentoring", ["Mentorship"]),
];

export const SKILLS: readonly SkillEntry[] = [
  ...LANGUAGES,
  ...FRONTEND,
  ...MOBILE,
  ...BACKEND,
  ...DATA_STORES,
  ...DATA_ENGINEERING,
  ...MACHINE_LEARNING,
  ...CLOUD_AND_INFRASTRUCTURE,
  ...DEVOPS_AND_OBSERVABILITY,
  ...TESTING,
  ...SECURITY,
  ...EMBEDDED_AND_OTHER,
  ...DESIGN_AND_PRODUCT,
];

export const SKILL_NAMES: readonly string[] = SKILLS.map((entry) => entry.name);

const SINGLE_CHARACTER = 1;
const LETTER_OR_DIGIT_BEFORE = "(?<![\\p{L}\\p{N}_])";
const LETTER_OR_DIGIT_AFTER = "(?![\\p{L}\\p{N}_+#])";
const SHORT_FORM_BEFORE = "(?<![\\p{L}\\p{N}_\\-.'’])(?<![Ss]eries )";
const SHORT_FORM_AFTER = "(?![\\p{L}\\p{N}_+#&\\-'’])";

function escapeForPattern(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\/]/gu, "\\$&");
}

function formPattern(form: string): string {
  const escaped = escapeForPattern(form);
  if (form.length === SINGLE_CHARACTER) {
    return `${SHORT_FORM_BEFORE}${escaped}${SHORT_FORM_AFTER}`;
  }
  return `${LETTER_OR_DIGIT_BEFORE}${escaped}${LETTER_OR_DIGIT_AFTER}`;
}

function buildMatcher(forms: readonly string[], flags: string): RegExp {
  const longestFirst = [...forms].sort((a, b) => b.length - a.length);
  return new RegExp(longestFirst.map(formPattern).join("|"), flags);
}

function buildIndexes() {
  const insensitive = new Map<string, string>();
  const sensitive = new Map<string, string>();
  for (const entry of SKILLS) {
    for (const form of [entry.name, ...entry.aliases]) {
      if (!entry.exactCase.includes(form)) {
        insensitive.set(form.toLowerCase(), entry.name);
      }
    }
    for (const form of entry.exactCase) sensitive.set(form, entry.name);
  }
  return { insensitive, sensitive };
}

const INDEXES = buildIndexes();
const INSENSITIVE_MATCHER = buildMatcher(
  [...INDEXES.insensitive.keys()],
  "giu",
);
const SENSITIVE_MATCHER = buildMatcher([...INDEXES.sensitive.keys()], "gu");

type SkillMention = { index: number; end: number; name: string };

function mentions(
  text: string,
  matcher: RegExp,
  lookup: (matched: string) => string | undefined,
): SkillMention[] {
  const found: SkillMention[] = [];
  for (const match of text.matchAll(matcher)) {
    const name = lookup(match[0]);
    if (name) {
      found.push({
        index: match.index,
        end: match.index + match[0].length,
        name,
      });
    }
  }
  return found;
}

export function findSkills(text: string): string[] {
  const found = [
    ...mentions(text, INSENSITIVE_MATCHER, (matched) =>
      INDEXES.insensitive.get(matched.toLowerCase()),
    ),
    ...mentions(text, SENSITIVE_MATCHER, (matched) =>
      INDEXES.sensitive.get(matched),
    ),
  ];
  found.sort((a, b) => a.index - b.index || b.end - a.end);
  const names: string[] = [];
  let coveredUntil = 0;
  for (const mention of found) {
    if (mention.index < coveredUntil) continue;
    coveredUntil = mention.end;
    if (!names.includes(mention.name)) names.push(mention.name);
  }
  return names;
}
