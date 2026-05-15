import { Routes, Route } from "react-router";
import { ConfigProvider } from "antd";
import ru_RU from "antd/locale/ru_RU";
import Header from "../header/header";
// import Replaces from "../../pages/replaces";
import Report from "../../pages/reportServices";
import Analysis from "../analysis/analysis";
import ReportsTemplates from "../../pages/reportsTemplates";
import ReportsScripts from "../../pages/reportsScripts";
import ReportsGroups from "../../pages/reportsGroups";
import ReportError from "../../pages/reportError";
import ReportLoop from "../../pages/reportLoop";
import Macros from "../../pages/macros";
import ReportTrends from "../../pages/reportTrends";
import ReportTemplatesCheck from "../../pages/reportTemplatesCheck";
import ReportJiraIncidents from "../../pages/reportJiraIncidents";
import DescriptionReplace from "../../pages/descriptionReplace";
import MacrosInfraCheck from "../../pages/macrosInfraCheck";
import Home from "../../pages/home";
import NotificationTagReplace from "../../pages/notificationTagReplace";
import ReportHostItems from "../../pages/reportHostItems";

function App() {
  return (
    <>
      <ConfigProvider locale={ru_RU}>
        <Header />
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/analysis" element={<Analysis />} />
          <Route path="/reportsServices" element={<Report />} />
          <Route path="/reportsTemplates" element={<ReportsTemplates />} />
          <Route path="/reportsScripts" element={<ReportsScripts />} />
          <Route path="/reportsGroups" element={<ReportsGroups />} />
          {/* <Route path="/replaces" element={<Replaces />} /> */}
          <Route path="/reportsError" element={<ReportError />} />
          <Route path="/reportsLoop" element={<ReportLoop />} />
          <Route path="/macros" element={<Macros />} />
          <Route path="/notificationTagReplace" element={<NotificationTagReplace />} />
          <Route path="/macrosInfraCheck" element={<MacrosInfraCheck />} />
          <Route path="/reportsTrends" element={<ReportTrends />} />
          <Route path="/reportsHostItems" element={<ReportHostItems />} />
          <Route path="/reportsTemplatesCheck" element={<ReportTemplatesCheck />} />
          <Route path="/jiraIncidents" element={<ReportJiraIncidents />} />
          <Route path="/descriptionReplace" element={<DescriptionReplace />} />
        </Routes>
      </ConfigProvider>
    </>
  );
}

export default App;
