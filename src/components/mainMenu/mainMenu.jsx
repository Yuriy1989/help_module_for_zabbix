import {
  AppstoreOutlined,
  ExceptionOutlined,
  HomeOutlined,
} from "@ant-design/icons";
import { Menu } from "antd";
import { NavLink, useLocation } from "react-router";

const items = [
  {
    key: "/",
    icon: <HomeOutlined />,
    label: <NavLink to="/">О программе</NavLink>,
  },
  {
    key: "/analysisMain",
    icon: <AppstoreOutlined />,
    label: "Аналитика",
    children: [
      {
        label: <NavLink to="/analysis">Аналитика по алертам</NavLink>,
        key: "/analysis",
      },
      {
        label: <NavLink to="/reportsTemplatesCheck">Проверка шаблонов на хостах</NavLink>,
        key: "/reportsTemplatesCheck",
      },
      {
        label: <NavLink to="/jiraIncidents">Проверка инцидентов Jira</NavLink>,
        key: "/jiraIncidents",
      },
      {
        label: <NavLink to="/macrosInfraCheck">Проверка инфраструктуры</NavLink>,
        key: "/macrosInfraCheck",
      },
    ],
  },
  {
    key: "reports",
    icon: <ExceptionOutlined />,
    label: "Отчеты",
    children: [
      {
        label: <NavLink to="/reportsServices">Отчеты по сервисам</NavLink>,
        key: "/reportsServices",
      },
      {
        label: <NavLink to="/reportsTemplates">Отчеты по шаблонам</NavLink>,
        key: "/reportsTemplates",
      },
      {
        label: <NavLink to="/reportsGroups">Отчеты по группам</NavLink>,
        key: "/reportsGroups",
      },
      // {
      //   label: <NavLink to="/reportsScripts">Отчеты по scripts</NavLink>,
      //   key: "/reportsScripts",
      // },
      {
        label: <NavLink to="/reportsError">Отчеты по дублирующим IP</NavLink>,
        key: "/reportsError",
      },
      {
        label: <NavLink to="/reportsLoop">Отчеты по событиям</NavLink>,
        key: "/reportsLoop",
      },
      {
        label: <NavLink to="/reportsTrends">Отчеты по трендам</NavLink>,
        key: "/reportsTrends",
      },
      {
        label: <NavLink to="/reportsHostItems">Отчеты по item хоста</NavLink>,
        key: "/reportsHostItems",
      },
    ],
  },
  {
    key: "macros",
    icon: <ExceptionOutlined />,
    label: "Macros",
    children: [
      {
        label: <NavLink to="/macros">Внесение изменения в макросы</NavLink>,
        key: "/macros",
      },
      {
        label: <NavLink to="/descriptionReplace">Поиск/замена в description</NavLink>,
        key: "/descriptionReplace",
      },
      {
        label: <NavLink to="/notificationTagReplace">Поиск/замена notification tag</NavLink>,
        key: "/notificationTagReplace",
      },
    ],
  },
];

const MainMenu = () => {
  const location = useLocation();
  const selectedKey = location.pathname || "/";

  return <Menu selectedKeys={[selectedKey]} mode="horizontal" items={items} />;
};

export default MainMenu;
