import {
  AlertOutlined,
  ApartmentOutlined,
  ArrowRightOutlined,
  BarChartOutlined,
  CheckCircleOutlined,
  ControlOutlined,
  DatabaseOutlined,
  DotChartOutlined,
  FundOutlined,
  SearchOutlined,
  SettingOutlined,
  ToolOutlined,
} from "@ant-design/icons";
import { Button, Typography } from "antd";
import { Link } from "react-router";
import "./home.css";

const { Title, Text } = Typography;

const sections = [
  {
    title: "Аналитика, проверки и аудит",
    description:
      "Инструменты аналитики, контроля качества конфигурации и аудита конфигурации хостов.",
    icon: <ControlOutlined />,
    theme: "audit",
    items: [
      {
        title: "Аналитика событий и инцидентов",
        path: "/analysis",
        description: "Просмотр событий, инцидентов в разрезе сервисов.",
        icon: <DotChartOutlined />,
      },
      {
        title: "Проверка шаблонов на хостах",
        path: "/reportsTemplatesCheck",
        description: "Проверка шаблонов и групп на хостах.",
        icon: <CheckCircleOutlined />,
      },
      {
        title: "Проверка инцидентов Jira",
        path: "/jiraIncidents",
        description:
          "Проверка заполнения инцидентов запросом информации из Jira.",
        icon: <AlertOutlined />,
      },
      {
        title: "Проверка инфраструктуры",
        path: "/macrosInfraCheck",
        description: "Сверка физических серверов и виртуальных машин.",
        icon: <ApartmentOutlined />,
      },
    ],
  },
  {
    title: "Отчеты",
    description:
      "Ежедневные выгрузки отчетов по сервисам, шаблонам, группам, трендам и другим сущностям для контроля состояния и выявления проблем.",
    icon: <BarChartOutlined />,
    theme: "reports",
    items: [
      {
        title: "Отчеты по сервисам",
        path: "/reportsServices",
        description: "Выгрузка хостов и триггеров по сервисам.",
        icon: <DatabaseOutlined />,
      },
      {
        title: "Отчеты по шаблонам",
        path: "/reportsTemplates",
        description: "Выгрузка триггеров и хостов в разрезе шаблонов zabbix.",
        icon: <CheckCircleOutlined />,
      },
      {
        title: "Отчеты по группам",
        path: "/reportsGroups",
        description: "Выгрузка триггеров и хостов в разрезе групп zabbix.",
        icon: <ApartmentOutlined />,
      },
      {
        title: "Отчеты по дублирующим IP",
        path: "/reportsError",
        description: "Поиск дублирующих IP-адресов в конфигурации хостов.",
        icon: <SearchOutlined />,
      },
      {
        title: "Отчеты по событиям",
        path: "/reportsLoop",
        description:
          "Выгрузка событий в разрезе severity, с возможностью фильтрации по группам.",
        icon: <AlertOutlined />,
      },
      {
        title: "Отчеты по трендам",
        path: "/reportsTrends",
        description: "Выгрузка трендов и истории по item.",
        icon: <FundOutlined />,
      },
      {
        title: "Отчеты по item хоста",
        path: "/reportsHostItems",
        description: "Выгрузка информации по item хоста.",
        icon: <FundOutlined />,
      },
    ],
  },

  {
    title: "Использование макросов",
    description:
      "Использование макросов для ускорения типовых административных задач.",
    icon: <ToolOutlined />,
    theme: "changes",
    items: [
      {
        title: "Внесение изменения в макросы",
        path: "/macros",
        description: "Массовая работа с макросами.",
        icon: <SettingOutlined />,
      },
      {
        title: "Поиск/замена в description",
        path: "/descriptionReplace",
        description:
          "Поиск и замена описаний description по хостам и триггерам.",
        icon: <SearchOutlined />,
      },
      {
        title: "Поиск и замена тега notification",
        path: "/notificationTagReplace",
        description:
          "Поиск и замена тега notification по хостам и триггерам.",
        icon: <SearchOutlined />,
      },
    ],
  },
];

const featureFacts = [
  { value: `${sections.length}`, label: "ключевых раздела" },
  {
    value: `${sections.reduce((total, section) => total + section.items.length, 0)}`,
    label: "рабочих модулей",
  },
];

const Home = () => {
  return (
    <div className="home-page">
      <section className="home-hero">
        <div className="home-hero__backdrop" />
        <div className="home-hero__content">
          <div className="home-hero__eyebrow">Web API for zabbix</div>
          <Title level={1} className="home-hero__title">
            Панель быстрого старта для отчетов, проверок и массовых изменений
          </Title>
          <Text className="home-hero__description">
            Информация берется из Zabbix API и Jira и представляется в виде
            удобных отчетов, инструментов аудита и массовых операций для
            администраторов мониторинга.
          </Text>

          <div className="home-hero__facts">
            {featureFacts.map((fact) => (
              <div key={fact.label} className="home-fact">
                <span className="home-fact__value">{fact.value}</span>
                <span className="home-fact__label">{fact.label}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="home-sections">
        {sections.map((section) => (
          <div
            key={section.title}
            className={`home-section-card home-section-card--${section.theme}`}
          >
            <div className="home-section-card__header">
              <div className="home-section-card__icon">{section.icon}</div>
              <div className="home-section-card__intro">
                <Title level={3} className="home-section-card__title">
                  {section.title}
                </Title>
                <Text className="home-section-card__description">
                  {section.description}
                </Text>
              </div>
            </div>

            <div className="home-grid">
              {section.items.map((item) => (
                <article key={item.path} className="home-module-card">
                  <div className="home-module-card__content">
                    <div className="home-module-card__badge">{item.icon}</div>
                    <Title level={4} className="home-module-card__title">
                      {item.title}
                    </Title>
                    <Text className="home-module-card__description">
                      {item.description}
                    </Text>
                  </div>

                  <Link to={item.path} className="home-link home-link--stretch">
                    <Button className="home-button home-button--ghost">
                      Открыть
                      <ArrowRightOutlined />
                    </Button>
                  </Link>
                </article>
              ))}
            </div>
          </div>
        ))}
      </section>
    </div>
  );
};

export default Home;
