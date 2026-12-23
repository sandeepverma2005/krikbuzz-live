import { Route, Routes } from "react-router-dom";

import Navbar from "./components/layout/Navbar.jsx";
import Home from "./pages/Home.jsx";
import Login from "./pages/Login.jsx";
import Signup from "./pages/Signup.jsx";
import MatchCenter from "./pages/MatchCenter.jsx";
import NotFound from "./pages/NotFound.jsx";

const App = () => {
    return (
        <>
            <Navbar />

            <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/login" element={<Login />} />
                <Route path="/signup" element={<Signup />} />
                <Route path="/matches/:id" element={<MatchCenter />} />
                <Route path="*" element={<NotFound />} />
            </Routes>
        </>
    );
};

export default App;